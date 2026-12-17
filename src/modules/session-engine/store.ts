import { and, eq } from "drizzle-orm";
import type { DB } from "@/db";
import {
  answers,
  events,
  messages,
  participants,
  preparedProblems,
  rooms,
  type StudyRoom,
} from "@/db/schema";
import { phaseLabels, Problem, type Phase } from "@/lib/contracts";

// Every phase write compares the version observed before any slow model calls.
export const sameVersion = (room: StudyRoom) =>
  and(eq(rooms.id, room.id), eq(rooms.version, room.version));

export function staleRoom(): never {
  throw new Problem("The room has moved on. Review the current step.", 409);
}

export const membership = (room: string, user: string) =>
  and(eq(participants.room, room), eq(participants.user, user));

export const currentConcept = (room: StudyRoom) =>
  and(eq(answers.room, room.id), eq(answers.idx, room.idx));

export async function recordEvent(
  db: DB,
  room: StudyRoom,
  type: string,
  author: string | null,
  payload: unknown = {},
) {
  await db.insert(events).values({
    room: room.id,
    author,
    type,
    phase: room.phase,
    idx: room.idx,
    payload,
  });
}

// The event triggers a Supabase refresh. Only the API returns message content.
export async function postMessage(
  db: DB,
  room: StudyRoom,
  kind: string,
  text: string,
  author: string | null = null,
  replyTo?: string,
) {
  const [row] = await db
    .insert(messages)
    .values({ room: room.id, kind, text, author, replyTo })
    .returning();
  await recordEvent(db, room, kind, author, { text });
  return row.id;
}

export async function lockRoom(tx: DB, room: StudyRoom) {
  const [current] = await tx
    .select()
    .from(rooms)
    .where(sameVersion(room))
    .for("update");
  if (!current) staleRoom();
  return current;
}

export async function transition(
  db: DB,
  room: StudyRoom,
  phase: Phase,
  extra: Partial<
    Pick<StudyRoom, "idx" | "spotlight" | "ended" | "plan" | "answerKeys">
  > = {},
) {
  const basePlan = extra.plan ?? room.plan;
  const [next] = await db
    .update(rooms)
    .set({
      phase,
      changed: new Date(),
      nudged: new Date(),
      version: room.version + 1,
      ...extra,
      plan: { ...basePlan, pending: undefined },
    })
    .where(sameVersion(room))
    .returning();
  if (!next) staleRoom();
  if (
    next.idx !== room.idx ||
    phase === "LOBBY" ||
    phase === "CONCEPT_INTRO" ||
    phase === "SYNTHESIZING_MEMORY"
  )
    await db.delete(preparedProblems).where(eq(preparedProblems.room, room.id));
  await postMessage(
    db,
    next,
    "system",
    phaseLabels[phase] + " · " + next.plan.concepts[next.idx].name,
  );
  return next;
}
