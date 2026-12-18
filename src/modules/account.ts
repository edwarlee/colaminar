import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import type { DB } from "@/db";
import {
  memories,
  links,
  rooms,
  participants,
  messages,
  events,
  profiles,
  answers,
  insights,
} from "@/db/schema";
import { Problem, type Memory, type Profile, nameSchema } from "@/lib/contracts";
import { admin } from "./identity";
import { forgetSpeaker } from "./session-engine/discussion";
import { cloud } from "@/lib/config/server";
import { z } from "zod";
import { PRIVACY_VERSION, textLimits } from "@/lib/config/limits";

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
    const [current] = await tx
      .select({ consent: profiles.consent })
      .from(profiles)
      .where(eq(profiles.id, me.id))
      .for("update");
    // Record when consent last changed and which privacy text the student saw.
    const changed = !current || current.consent !== input.consent;
    await tx
      .update(profiles)
      .set({
        ...input,
        ...(changed
          ? { consentAt: new Date(), consentVersion: PRIVACY_VERSION }
          : {}),
      })
      .where(eq(profiles.id, me.id));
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

// Everything stored about the student, without other students' answers or server-only notes.
export async function exportAccount(db: DB, me: Profile) {
  const [stored] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.id, me.id));
  if (!stored) throw new Problem("Account unavailable.", 404);
  let email = stored.email ?? null;
  if (cloud && !me.guest) {
    const { data } = await admin().auth.admin.getUserById(me.id);
    email = data.user?.email ?? email;
  }
  const memberships = await db
    .select({
      code: rooms.code,
      title: rooms.title,
      phase: rooms.phase,
      created: rooms.created,
      ended: rooms.ended,
      host: rooms.host,
      roomId: rooms.id,
      name: participants.name,
      lastSeen: participants.seen,
      transcription: participants.stt,
      transcriptionAt: participants.sttAt,
      spokenMs: participants.spokenMs,
      turns: participants.turns,
    })
    .from(participants)
    .innerJoin(rooms, eq(rooms.id, participants.room))
    .where(eq(participants.user, me.id))
    .orderBy(asc(rooms.created));
  const codes = new Map(memberships.map((m) => [m.roomId, m.code]));
  const code = (room: string) => codes.get(room) ?? null;
  const written = await db
    .select()
    .from(messages)
    .where(eq(messages.author, me.id))
    .orderBy(asc(messages.created));
  const submitted = await db
    .select()
    .from(answers)
    .where(eq(answers.user, me.id))
    .orderBy(asc(answers.created));
  const discussion = await db
    .select()
    .from(insights)
    .where(eq(insights.user, me.id));
  const linked = await db
    .select({
      id: memories.id,
      room: memories.room,
      created: memories.created,
      summary: memories.summary,
      personal: links.personal,
    })
    .from(links)
    .innerJoin(memories, eq(links.memory, memories.id))
    .where(eq(links.user, me.id))
    .orderBy(desc(memories.created));
  // Same view as the archive: the student's own profile, peers masked.
  const mask = (id: string) => (id === me.id ? me.id : "peer");
  return {
    format: "colaminar-export-v1",
    exported_at: new Date().toISOString(),
    privacy_version: PRIVACY_VERSION,
    profile: {
      id: stored.id,
      display_name: stored.name,
      email,
      guest: stored.guest,
      university: stored.university,
      training_consent: stored.consent,
      training_consent_changed_at: stored.consentAt?.toISOString() ?? null,
      training_consent_version: stored.consentVersion,
      created_at: stored.created.toISOString(),
    },
    rooms: memberships.map((m) => ({
      code: m.code,
      title: m.title,
      phase: m.phase,
      hosted: m.host === me.id,
      created_at: m.created.toISOString(),
      ended_at: m.ended?.toISOString() ?? null,
      display_name: m.name,
      last_seen: m.lastSeen.toISOString(),
      transcription_consent: m.transcription,
      transcription_consent_at: m.transcriptionAt?.toISOString() ?? null,
      spoken_ms: m.spokenMs,
      speaking_turns: m.turns,
    })),
    messages: written.map((m) => ({
      room: code(m.room),
      text: m.text,
      created_at: m.created.toISOString(),
    })),
    submissions: submitted.map((a) => ({
      room: code(a.room),
      problem: a.idx,
      answer: a.answer,
      confidence: a.level,
      check_in: a.check,
      takeaway: a.takeaway,
      evaluation: a.evaluation,
      created_at: a.created.toISOString(),
    })),
    discussion_insights: discussion.map((d) => ({
      room: code(d.room),
      insight: d.insight,
      created_at: d.created.toISOString(),
    })),
    memories: linked.map(({ id, room, created, summary, personal }) => ({
      id,
      room: code(room),
      created_at: created.toISOString(),
      summary: {
        ...summary,
        peer_explanations: summary.peer_explanations.map((item) => ({
          ...item,
          explainer_user_id: mask(item.explainer_user_id),
          listener_user_ids: item.listener_user_ids.map(mask),
        })),
        participant_profiles: [personal],
      },
    })),
  };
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
      if (!room) continue;
      let host = room.host;
      if (host === me.id) {
        // Hand the room to the longest-standing remaining member so their Memories survive.
        // A room the host studied alone goes with the profile through the cascade.
        const [successor] = await tx
          .select({ user: participants.user })
          .from(participants)
          .where(
            and(eq(participants.room, room.id), ne(participants.user, me.id)),
          )
          .orderBy(asc(participants.tone))
          .limit(1);
        if (!successor) continue;
        host = successor.user;
      }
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
          host,
          // The host's legacy upload is removed from storage below.
          pdf: host === room.host ? room.pdf : null,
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
    // Rooms that removed this student keep no trace of the id.
    await tx
      .update(rooms)
      .set({ removed: sql`array_remove(${rooms.removed}, ${me.id}::uuid)` })
      .where(sql`${me.id}::uuid = any(${rooms.removed})`);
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
