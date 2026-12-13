import { and, eq } from "drizzle-orm";
import type { DB } from "@/db";
import { participants, events, profiles, rooms } from "@/db/schema";
import { choices, phases } from "@/lib/contracts";

// Export only fixed categories. Never copy free text, model output or IDs into JSONL.
export async function* trainingRows(db: DB) {
  const eligible = await db
    .select({ id: rooms.id })
    .from(rooms)
    .where(and(eq(rooms.phase, "COMPLETED"), eq(rooms.excluded, false)));
  for (const { id } of eligible) {
    const group = await db
      .select({ user: participants.user, consent: profiles.consent })
      .from(participants)
      .innerJoin(profiles, eq(profiles.id, participants.user))
      .where(eq(participants.room, id))
      .orderBy(participants.tone);
    if (!group.length || group.some((p) => !p.consent)) continue;
    const roles = new Map(group.map((m, i) => [m.user, "student_" + (i + 1)]));
    const log = await db
      .select()
      .from(events)
      .where(eq(events.room, id))
      .orderBy(events.id);
    if (!log.length || log.some((e) => e.author && !roles.has(e.author)))
      continue;
    const types = [
      "create",
      "join",
      "system",
      "human",
      "voice",
      "ai",
      "pair",
      "answer",
      "check",
    ];
    const turns = log
      .filter(
        (e) => types.includes(e.type) && phases.some((p) => p === e.phase),
      )
      .map((e) => {
        const value =
          e.payload && typeof e.payload === "object"
            ? (e.payload as Record<string, unknown>)
            : {};
        const check = choices.safeParse(value.check);
        return {
          phase: e.phase,
          concept: e.idx,
          type: e.type,
          actor: e.author
            ? roles.get(e.author)
            : e.type === "system"
              ? "system"
              : "ai_facilitator",
          elapsed_sec: Math.max(
            0,
            Math.round((e.created.getTime() - log[0].created.getTime()) / 1000),
          ),
          confidence:
            e.type === "answer" && typeof value.level === "number"
              ? value.level
              : undefined,
          explainer:
            e.type === "pair"
              ? (roles.get(String(value.explainer)) ?? null)
              : undefined,
          outcome: e.type === "check" && check.success ? check.data : undefined,
        };
      });
    if (
      await db.$count(rooms, and(eq(rooms.id, id), eq(rooms.excluded, false)))
    )
      yield JSON.stringify({ schema_version: "v1", turns });
  }
}
