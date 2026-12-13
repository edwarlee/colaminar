import { and, eq } from "drizzle-orm";
import type { DB } from "@/db";
import {
  answers,
  rooms,
  type Answer,
  type AnswerKey,
  type StudyRoom,
} from "@/db/schema";
import type { Pairing, Plan } from "@/lib/contracts";
import {
  currentConcept,
  lockRoom,
  recordEvent,
  sameVersion,
  transition,
} from "./store";
import { answerKey, keysForPlan } from "./answer-keys";
import { gradeChoice, reviewUnkeyed, selectSpotlight } from "./grading";
import { requireAnswers, withGeneration } from "./progression";

async function executeUnkeyedReview(db: DB, active: StudyRoom) {
  const entries = await db
    .select()
    .from(answers)
    .where(currentConcept(active));
  const { evaluations, key } = await reviewUnkeyed(active, entries);
  await db.transaction((tx) =>
    publishReview(tx, active, entries, evaluations, key),
  );
}

export async function runClaimedReview(
  db: DB,
  active: StudyRoom,
  previousPlan: Plan,
) {
  const clean = { ...active, plan: { ...active.plan, pending: undefined } };
  try {
    await executeUnkeyedReview(db, clean);
  } catch (error) {
    const [restored] = await db
      .update(rooms)
      .set({
        version: active.version + 1,
        plan: { ...previousPlan, pending: undefined },
      })
      .where(sameVersion(active))
      .returning();
    if (restored) await recordEvent(db, restored, "generating_failed", null);
    throw error;
  }
}

// A manual retry or the final submission of an unkeyed problem arrives here.
// Model calls always run outside the write transaction.
export async function startReview(db: DB, room: StudyRoom) {
  const key = answerKey(room);
  if (key) {
    // Manual retry, for example after a roster change. Serialize with joins.
    return db.transaction(async (tx) => {
      const current = await lockRoom(tx, room);
      await requireAnswers(tx, current);
      await finishChoiceReview(tx, current, key);
    });
  }
  return withGeneration(
    db,
    room,
    "Reviewing answers",
    (active) => executeUnkeyedReview(db, active),
    (tx) => requireAnswers(tx, room),
  );
}

// Called with the room locked, including from the final submission transaction.
export async function finishChoiceReview(
  tx: DB,
  room: StudyRoom,
  key: AnswerKey,
) {
  const entries = await tx.select().from(answers).where(currentConcept(room));
  const evaluations = entries.map(
    (entry) => entry.evaluation ?? gradeChoice(entry, key),
  );
  await publishReview(tx, room, entries, evaluations);
}

async function publishReview(
  tx: DB,
  room: StudyRoom,
  entries: Answer[],
  evaluations: Pairing["evaluations"],
  recoveredKey?: AnswerKey,
) {
  const spotlight = selectSpotlight(entries, evaluations);
  const updated = await transition(
    tx,
    room,
    spotlight ? "PEER_EXPLAIN" : "COMPREHENSION_CHECK",
    {
      spotlight,
      answerKeys: recoveredKey
        ? keysForPlan(room.plan, room.answerKeys, {
            concept: room.plan.concepts[room.idx],
            key: recoveredKey,
          })
        : room.answerKeys,
    },
  );
  // Keyed answers were already graded at insert time. Unkeyed reviews are saved here.
  const alreadyGraded = new Set(
    entries.filter((e) => e.evaluation).map((e) => e.user),
  );
  for (const evaluation of evaluations) {
    if (alreadyGraded.has(evaluation.user_id)) continue;
    await tx
      .update(answers)
      .set({ evaluation })
      .where(and(currentConcept(room), eq(answers.user, evaluation.user_id)));
  }
  if (spotlight) await recordEvent(tx, updated, "pair", null, spotlight);
}
