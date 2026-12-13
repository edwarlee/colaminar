import { and, asc, eq, inArray } from "drizzle-orm";
import type { DB } from "@/db";
import {
  memories,
  links,
  rooms,
  participants,
  messages,
  events,
  profiles,
} from "@/db/schema";
import { Problem, type Memory, type Profile, nameSchema } from "@/lib/contracts";
import { admin } from "./identity";
import { forgetSpeaker } from "./session-engine/discussion";
import { cloud } from "@/lib/config/server";
import { z } from "zod";
import { textLimits } from "@/lib/config/limits";

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function scrubText(text: string, userId: string, names: string[]) {
  let out = text.replaceAll(userId, "deleted");
  for (const raw of new Set(names.map((n) => n.trim()).filter(Boolean))) {
    const pattern = `(?<![\\p{L}\\p{N}_])${escapeRegExp(raw)}(?![\\p{L}\\p{N}_])`;
    const flags = raw.length >= 2 ? "giu" : "gu";
    out = out.replace(new RegExp(pattern, flags), "[removed]");
  }
  return out;
}

function scrubMemoryProse(summary: Memory, userId: string, names: string[]): Memory {
  const clean = (s: string) => scrubText(s, userId, names);
  return {
    ...summary,
    subject: clean(summary.subject),
    subject_tags: summary.subject_tags.map(clean),
    session_title: clean(summary.session_title),
    concepts_covered: summary.concepts_covered.map((c) => ({
      ...c,
      name: clean(c.name),
      key_takeaway: clean(c.key_takeaway),
    })),
    qa_pairs: summary.qa_pairs.map((q) => ({
      ...q,
      question: clean(q.question),
      ideal_answer: clean(q.ideal_answer),
      misconceptions_resolved: q.misconceptions_resolved.map((m) => ({
        misconception: clean(m.misconception),
        resolution: clean(m.resolution),
      })),
    })),
    peer_explanations: summary.peer_explanations.map((p) => ({
      ...p,
      explanation_summary: clean(p.explanation_summary),
      effectiveness: clean(p.effectiveness),
    })),
    participant_profiles: summary.participant_profiles.map((p) => ({
      ...p,
      strengths: p.strengths.map(clean),
      weaknesses: p.weaknesses.map(clean),
      recommended_next_topics: p.recommended_next_topics.map(clean),
    })),
  };
}

export async function updateAccount(db: DB, me: Profile, body: unknown) {
  const input = z
    .object({
      name: nameSchema,
      university: z.string().trim().max(textLimits.university),
      consent: z.boolean(),
    })
    .parse(body);
  await db.transaction(async (tx) => {
    await tx.update(profiles).set(input).where(eq(profiles.id, me.id));
    // Revoking consent excludes old rooms even if the user later opts back in.
    if (!input.consent)
      await tx
        .update(rooms)
        .set({ excluded: true })
        .where(
          inArray(
            rooms.id,
            tx
              .select({ id: participants.room })
              .from(participants)
              .where(eq(participants.user, me.id)),
          ),
        );
  });
}

export async function eraseAccount(db: DB, me: Profile) {
  const hosted = await db.select().from(rooms).where(eq(rooms.host, me.id));
  const files = hosted.flatMap((room) => (room.pdf ? [room.pdf] : []));
  await db.transaction(async (tx) => {
    // Lock rooms in deterministic ID order to avoid AB-BA deadlocks across concurrent erasures.
    const joined = await tx
      .select()
      .from(participants)
      .where(eq(participants.user, me.id))
      .orderBy(asc(participants.room));
    for (const membership of joined) {
      const [room] = await tx
        .select()
        .from(rooms)
        .where(eq(rooms.id, membership.room))
        .for("update");
      if (!room || room.host === me.id) continue;
      const names = [membership.name, me.name];
      // Clear pending generation lock and cached chat recaps, and keep spotlight valid in PEER_EXPLAIN.
      const scrubbedPlan = {
        ...room.plan,
        pending: undefined,
        concepts: room.plan.concepts.map((c) => ({ ...c, recap: undefined })),
      };
      const scrubbedSpotlight = room.spotlight
        ? {
            ...room.spotlight,
            explainer:
              room.spotlight.explainer === me.id
                ? null
                : room.spotlight.explainer,
            partners: room.spotlight.partners.filter((id) => id !== me.id),
            cue: scrubText(room.spotlight.cue, me.id, names),
            misconceptions: room.spotlight.misconceptions.map((m) =>
              scrubText(m, me.id, names),
            ),
          }
        : null;
      await tx
        .update(rooms)
        .set({
          excluded: true,
          plan: scrubbedPlan,
          spotlight: scrubbedSpotlight,
          version: room.version + 1,
        })
        .where(eq(rooms.id, room.id));
      const [memory] = await tx
        .select()
        .from(memories)
        .where(eq(memories.room, room.id));
      if (memory) {
        const filtered: Memory = {
          ...memory.summary,
          participant_profiles: memory.summary.participant_profiles.filter(
            (p) => p.user_id !== me.id,
          ),
          peer_explanations: memory.summary.peer_explanations
            .filter((p) => p.explainer_user_id !== me.id)
            .map((p) => ({
              ...p,
              listener_user_ids: p.listener_user_ids.filter(
                (id) => id !== me.id,
              ),
            })),
        };
        const cleaned = scrubMemoryProse(filtered, me.id, names);
        await tx
          .update(memories)
          .set({ summary: cleaned })
          .where(eq(memories.id, memory.id));
        for (const p of cleaned.participant_profiles)
          await tx
            .update(links)
            .set({ personal: p })
            .where(and(eq(links.memory, memory.id), eq(links.user, p.user_id)));
      }
      // Utterances and evaluations go with the profile. Remove shared derived notes too.
      await forgetSpeaker(tx, room.id, me.id, names);
      await tx
        .delete(events)
        .where(
          and(eq(events.room, room.id), inArray(events.type, ["pair", "ai"])),
        );
      await tx
        .delete(messages)
        .where(and(eq(messages.room, room.id), eq(messages.kind, "ai")));
    }
    await tx.delete(profiles).where(eq(profiles.id, me.id));
  });
  if (cloud && files.length) {
    const { error } = await admin().storage.from("study-pdfs").remove(files);
    if (error) console.warn("Could not remove legacy documents after erasure");
  }
  if (cloud) {
    const { error } = await admin().auth.admin.deleteUser(me.id);
    if (error)
      throw new Problem(
        "Study data removed. Retry to remove your sign-in.",
        502,
      );
  }
}
