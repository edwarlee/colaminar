import { and, eq } from "drizzle-orm";
import type { DB } from "@/db";
import {
  rooms,
  participants,
  answers,
  messages,
  memories,
  events,
  links,
  signals,
  type StudyRoom,
} from "@/db/schema";
import { phaseLabels, type Phase } from "@/lib/contracts";
import { roomTiming } from "@/lib/config/limits";
import {
  sameVersion,
  staleRoom,
  postMessage,
  recordEvent,
  currentConcept,
} from "./store";
import { chooseExplainer } from "./facilitator";
import { synthesizeMemory } from "../memory/synthesize";

async function transition(
  db: DB,
  room: StudyRoom,
  phase: Phase,
  extra: Partial<Pick<StudyRoom, "idx" | "spotlight" | "ended">> = {},
) {
  const [next] = await db
    .update(rooms)
    .set({
      phase,
      changed: new Date(),
      nudged: new Date(),
      version: room.version + 1,
      ...extra,
    })
    .where(sameVersion(room))
    .returning();
  if (!next) staleRoom();
  await postMessage(
    db,
    next,
    "system",
    phaseLabels[phase] + " · " + next.plan.concepts[next.idx].name,
  );
  return next;
}

// Keep the normal concept cycle separate from model calls and database writes.
export function nextStep(room: Pick<StudyRoom, "phase" | "idx" | "plan">) {
  const { phase, idx } = room;
  switch (phase) {
    case "LOBBY":
      return { phase: "CONCEPT_INTRO", idx } as const;
    case "CONCEPT_INTRO":
      return { phase: "DIAGNOSTIC_SUBMIT", idx } as const;
    case "DIAGNOSTIC_SUBMIT":
      return { phase: "PEER_EXPLAIN", idx } as const;
    case "PEER_EXPLAIN":
      return { phase: "COMPREHENSION_CHECK", idx } as const;
    case "COMPREHENSION_CHECK":
      if (idx + 1 === room.plan.concepts.length)
        return { phase: "SYNTHESIZING_MEMORY", idx } as const;
      return { phase: "CONCEPT_INTRO", idx: idx + 1 } as const;
    case "SYNTHESIZING_MEMORY":
    case "COMPLETED":
      return staleRoom();
  }
}

export async function advancePhase(db: DB, room: StudyRoom) {
  const next = nextStep(room);
  if (next.phase === "SYNTHESIZING_MEMORY") return finishSession(db, room);
  if (next.phase === "PEER_EXPLAIN") return startDiscussion(db, room);
  await db.transaction((tx) =>
    transition(tx, room, next.phase, { idx: next.idx, spotlight: null }),
  );
}

async function startDiscussion(db: DB, room: StudyRoom) {
  const entries = await db.select().from(answers).where(currentConcept(room));
  const { evaluations, ...spotlight } = await chooseExplainer(room, entries);
  return db.transaction(async (tx) => {
    const updated = await transition(tx, room, "PEER_EXPLAIN", { spotlight });
    for (const evaluation of evaluations) {
      if (entries.some((a) => a.user === evaluation.user_id))
        await tx
          .update(answers)
          .set({ evaluation })
          .where(
            and(currentConcept(room), eq(answers.user, evaluation.user_id)),
          );
    }
    await recordEvent(tx, updated, "pair", null, spotlight);
  });
}

// Commit the busy phase first. Generate outside the transaction, then publish
// the Memory and all personal links together, only if we still own this version.
export async function finishSession(db: DB, previous: StudyRoom) {
  if (
    previous.phase === "SYNTHESIZING_MEMORY" &&
    Date.now() - previous.changed.getTime() < roomTiming.memoryRetryMs
  )
    staleRoom();
  const generating = await db.transaction((tx) =>
    transition(tx, previous, "SYNTHESIZING_MEMORY"),
  );
  try {
    const members = await db
      .select()
      .from(participants)
      .where(eq(participants.room, generating.id));
    const rows = await db
      .select()
      .from(answers)
      .where(eq(answers.room, generating.id));
    const chat = await db
      .select()
      .from(messages)
      .where(eq(messages.room, generating.id))
      .orderBy(messages.created);
    const log = await db
      .select()
      .from(events)
      .where(eq(events.room, generating.id))
      .orderBy(events.id);
    const summary = await synthesizeMemory(
      generating,
      members,
      rows,
      chat,
      log,
    );
    await db.transaction(async (tx) => {
      await transition(tx, generating, "COMPLETED", { ended: new Date() });
      const [saved] = await tx
        .insert(memories)
        .values({ room: generating.id, summary })
        .returning();
      await tx.insert(links).values(
        summary.participant_profiles.map((personal) => ({
          user: personal.user_id,
          memory: saved.id,
          personal,
        })),
      );
      await tx.delete(signals).where(eq(signals.room, generating.id));
      await tx
        .update(participants)
        .set({ voice: "off", stt: false })
        .where(eq(participants.room, generating.id));
    });
  } catch (error) {
    // A failed attempt can restore its own phase but cannot undo a later retry.
    await db
      .update(rooms)
      .set({
        phase: previous.phase,
        version: generating.version + 1,
        changed: previous.changed,
      })
      .where(sameVersion(generating));
    throw error;
  }
}
