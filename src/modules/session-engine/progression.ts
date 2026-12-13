import { and, eq, isNotNull, desc, inArray } from "drizzle-orm";
import type { DB } from "@/db";
import {
  answers,
  events,
  participants,
  rooms,
  type StudyRoom,
} from "@/db/schema";
import { Problem } from "@/lib/contracts";
import { roomTiming } from "@/lib/config/limits";
import { currentConcept, recordEvent, sameVersion, staleRoom } from "./store";
import { mastery } from "./facilitator";

export function working(room: StudyRoom) {
  const job = room.plan.pending;
  return !!job && Date.now() - job.started < roomTiming.memoryRetryMs;
}

export async function readiness(db: DB, room: StudyRoom, override = false) {
  const total = await db.$count(participants, eq(participants.room, room.id));
  const rows = await db
    .select({ check: answers.check })
    .from(answers)
    .where(currentConcept(room));
  if (rows.filter((r) => r.check).length !== total)
    throw new Problem("Wait for everyone to check in before continuing.");
  const score = mastery(rows);
  if (score < 1 && !override)
    throw new Problem(
      "Someone needs more practice. Confirm before continuing.",
    );
  return score;
}

export async function requireAnswers(db: DB, room: StudyRoom) {
  const total = await db.$count(participants, eq(participants.room, room.id));
  const submitted = await db.$count(
    answers,
    and(currentConcept(room), isNotNull(answers.answer)),
  );
  if (submitted !== total)
    throw new Problem(
      "Wait for everyone to submit before starting discussion.",
    );
}

// Claim an action before the slow request. Do not hold a database transaction during inference.
// The version prevents a late response from overwriting a retry after a disconnected request.
export async function withGeneration(
  db: DB,
  room: StudyRoom,
  label: string,
  work: (active: StudyRoom) => Promise<void>,
  validate?: (tx: DB) => Promise<void>,
) {
  if (working(room)) staleRoom();
  const active = await db.transaction(async (tx) => {
    const [claimed] = await tx
      .update(rooms)
      .set({
        version: room.version + 1,
        plan: { ...room.plan, pending: { label, started: Date.now() } },
      })
      .where(sameVersion(room))
      .returning();
    if (!claimed) staleRoom();
    await validate?.(tx);
    await recordEvent(tx, claimed, "generating", null);
    return claimed;
  });
  const clean = { ...active, plan: { ...active.plan, pending: undefined } };
  try {
    await work(clean);
  } catch (error) {
    const [restored] = await db
      .update(rooms)
      .set({
        version: active.version + 1,
        plan: { ...room.plan, pending: undefined },
      })
      .where(sameVersion(active))
      .returning();
    if (restored) await recordEvent(db, restored, "generating_failed", null);
    throw error;
  }
}

export async function recap(db: DB, room: StudyRoom) {
  const recent = await db
    .select({ payload: events.payload })
    .from(events)
    .where(
      and(
        eq(events.room, room.id),
        eq(events.idx, room.idx),
        inArray(events.type, ["human", "ai"]),
      ),
    )
    .orderBy(desc(events.id))
    .limit(3);
  return [
    room.spotlight?.cue.slice(0, 150),
    room.spotlight?.misconceptions.join(" · ").slice(0, 120),
    ...recent
      .reverse()
      .map((m) => String((m.payload as { text: string }).text).slice(0, 120)),
  ]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 650);
}
