import { eq } from "drizzle-orm";
import type { DB } from "@/db";
import { answers, participants, rooms, type StudyRoom } from "@/db/schema";
import { Problem } from "@/lib/contracts";
import type { StudyCommand } from "@/lib/room-commands";
import {
  currentConcept,
  recordEvent,
  lockRoom,
  sameVersion,
  staleRoom,
} from "./store";
import { gradeChoice } from "./grading";
import { answerKey } from "./answer-keys";
import { runClaimedReview, finishChoiceReview } from "./review";

type Submission = Extract<StudyCommand, { op: "answer" | "check" }>;

export async function saveSubmission(
  db: DB,
  room: StudyRoom,
  userId: string,
  command: Submission,
) {
  const { op, ...value } = command;
  const expectedPhase =
    op === "answer" ? "DIAGNOSTIC_SUBMIT" : "COMPREHENSION_CHECK";
  if (room.phase !== expectedPhase) staleRoom();

  const options = room.plan.concepts[room.idx].options;
  if (
    command.op === "answer" &&
    options?.length &&
    !options.includes(command.answer)
  )
    throw new Problem("Choose one of the listed answers.");

  // Serialize with joins and phase changes so only the last answer triggers discussion.
  const claimedReview = await db.transaction(async (tx) => {
    const current = await lockRoom(tx, room);
    const key = answerKey(current);
    const evaluation =
      key && command.op === "answer"
        ? gradeChoice(
            { user: userId, answer: command.answer, level: command.level },
            key,
          )
        : undefined;
    const insert = tx.insert(answers).values({
      user: userId,
      room: room.id,
      idx: room.idx,
      evaluation,
      ...value,
    });
    if (op === "answer") {
      const saved = await insert.onConflictDoNothing().returning();
      if (!saved.length) throw new Problem("Your answer is already saved.");
    } else {
      // Students can join after discussion starts. A check-in can be the first row for this student.
      await insert.onConflictDoUpdate({
        target: [answers.room, answers.user, answers.idx],
        set: value,
      });
    }
    // Minimize private data in session_events; raw answer/takeaway stay only in answers.
    const eventPayload =
      command.op === "answer"
        ? { level: command.level }
        : { check: command.check };
    await recordEvent(tx, current, op, userId, eventPayload);
    if (op === "check") return null;
    const submitted = await tx.$count(answers, currentConcept(current));
    const rosterSize = await tx.$count(
      participants,
      eq(participants.room, room.id),
    );
    if (submitted !== rosterSize) return null;
    if (!key) {
      // Claim the review lock atomically so concurrent joins cannot race with startReview.
      const [claimed] = await tx
        .update(rooms)
        .set({
          version: current.version + 1,
          plan: {
            ...current.plan,
            pending: { label: "Reviewing answers", started: Date.now() },
          },
        })
        .where(sameVersion(current))
        .returning();
      if (!claimed) staleRoom();
      await recordEvent(tx, claimed, "generating", null);
      return { active: claimed, previousPlan: current.plan };
    }
    await finishChoiceReview(tx, current, key);
    return null;
  });
  if (claimedReview)
    await runClaimedReview(db, claimedReview.active, claimedReview.previousPlan);
}
