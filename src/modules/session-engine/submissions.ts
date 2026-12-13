import { eq } from "drizzle-orm";
import type { DB } from "@/db";
import { answers, participants, type StudyRoom } from "@/db/schema";
import { Problem } from "@/lib/contracts";
import type { StudyCommand } from "@/lib/room-commands";
import { currentConcept, recordEvent, lockRoom, staleRoom } from "./store";
import { gradeChoice } from "./grading";
import { answerKey } from "./answer-keys";
import { startReview, finishChoiceReview } from "./review";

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
  const needsReview = await db.transaction(async (tx) => {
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
    await recordEvent(tx, room, op, userId, value);
    if (op === "check") return false;
    const submitted = await tx.$count(answers, currentConcept(room));
    const rosterSize = await tx.$count(
      participants,
      eq(participants.room, room.id),
    );
    if (submitted !== rosterSize) return false;
    if (!key) return true;
    await finishChoiceReview(tx, current, key);
    return false;
  });
  if (needsReview) await startReview(db, room);
}
