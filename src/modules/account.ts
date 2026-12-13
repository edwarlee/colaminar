import { and, eq, inArray } from "drizzle-orm";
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
import { Problem, type Profile, nameSchema } from "@/lib/contracts";
import { admin } from "./identity";
import { forgetSpeaker } from "./session-engine/discussion";
import { cloud } from "@/lib/config/server";
import { z } from "zod";
import { textLimits } from "@/lib/config/limits";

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
  if (cloud && files.length) {
    const { error } = await admin().storage.from("study-pdfs").remove(files);
    if (error)
      throw new Problem(
        "Could not remove your documents. Retry deletion.",
        502,
      );
  }
  await db.transaction(async (tx) => {
    const joined = await tx
      .select()
      .from(participants)
      .where(eq(participants.user, me.id));
    for (const membership of joined) {
      const [room] = await tx
        .select()
        .from(rooms)
        .where(eq(rooms.id, membership.room))
        .for("update");
      if (!room || room.host === me.id) continue;
      // Remove personal content and derived references, keeping classmates' study notes.
      const clean = <T>(value: T): T =>
        JSON.parse(JSON.stringify(value), (_, s) =>
          typeof s === "string"
            ? s
                .replaceAll(me.id, "deleted")
                .replaceAll(membership.name, "[removed]")
            : s,
        );
      await tx
        .update(rooms)
        .set({ excluded: true, spotlight: null, version: room.version + 1 })
        .where(eq(rooms.id, room.id));
      const [memory] = await tx
        .select()
        .from(memories)
        .where(eq(memories.room, room.id));
      if (memory) {
        const summary = memory.summary;
        summary.participant_profiles = summary.participant_profiles.filter(
          (p) => p.user_id !== me.id,
        );
        summary.peer_explanations = summary.peer_explanations
          .filter((p) => p.explainer_user_id !== me.id)
          .map((p) => ({
            ...p,
            listener_user_ids: p.listener_user_ids.filter((id) => id !== me.id),
          }));
        await tx
          .update(memories)
          .set({ summary: clean(summary) })
          .where(eq(memories.id, memory.id));
        for (const p of summary.participant_profiles)
          await tx
            .update(links)
            .set({ personal: clean(p) })
            .where(and(eq(links.memory, memory.id), eq(links.user, p.user_id)));
      }
      // Utterances and evaluations go with the profile. Remove the shared notes too.
      await forgetSpeaker(tx, room.id, me.id);
      await tx
        .delete(events)
        .where(and(eq(events.room, room.id), eq(events.type, "pair")));
      await tx
        .delete(messages)
        .where(and(eq(messages.room, room.id), eq(messages.kind, "ai")));
    }
    await tx.delete(profiles).where(eq(profiles.id, me.id));
  });
  if (cloud) {
    const { error } = await admin().auth.admin.deleteUser(me.id);
    if (error)
      throw new Problem(
        "Study data removed. Retry to remove your sign-in.",
        502,
      );
  }
}
