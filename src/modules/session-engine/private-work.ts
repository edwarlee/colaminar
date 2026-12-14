import { and, eq, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { answers, type StudyRoom } from "@/db/schema";
import { Problem, feedbackSchema } from "@/lib/contracts";
import { config } from "@/lib/config/server";
import { structured } from "@/lib/ai/models";
import { prompts } from "@/lib/ai/prompts";
import type { StudyCommand } from "@/lib/room-commands";
import { currentConcept, lockRoom, staleRoom } from "./store";
import { answerKey } from "./answer-keys";
import { choiceFeedback } from "./grading";
import { sharedContext } from "./context";
import { z } from "zod";

export async function privateWork(
  db: DB,
  room: StudyRoom,
  user: string,
  cmd: Extract<StudyCommand, { op: "followup" | "revise" }>,
) {
  if (room.phase !== "PEER_EXPLAIN" && room.phase !== "COMPREHENSION_CHECK")
    staleRoom();
  const own = and(currentConcept(room), eq(answers.user, user));
  const [row] = await db.select().from(answers).where(own);
  if (!row?.evaluation || !row.answer)
    throw new Problem("Submit an answer first.");
  const evaluation = row.evaluation;
  const updated = { ...evaluation };
  if (cmd.op === "revise") {
    if (room.phase !== "COMPREHENSION_CHECK" || evaluation.revision)
      staleRoom();
    const key = answerKey(room);
    const liveFeedback = feedbackSchema.extend({
      verdict: z.enum(["Correct", "Partially correct", "Incorrect"]),
    });
    const feedback =
      key && room.plan.concepts[room.idx].options?.includes(cmd.answer)
        ? choiceFeedback(key, cmd.answer)
        : !config.ai
          ? {
              verdict: "Self-review" as const,
              reason: "Your revision is saved.",
              hint: "Compare the two attempts. Which step changed?",
            }
          : await structured(
              liveFeedback,
              prompts.revise,
              {
                mode: room.plan.mode,
                concept: room.plan.concepts[room.idx],
                answer: cmd.answer,
              },
              null,
              "reasoning",
              { temperature: 0.2, stage: "grade" },
            );
    updated.revision = { answer: cmd.answer, feedback };
  } else {
    const thread = evaluation.thread ?? [];
    const { reply } = await structured(
      z.object({ reply: z.string().trim().min(1).max(2400) }),
      prompts.followup,
      {
        ...sharedContext(room, cmd.question),
        answer: row.answer,
        feedback: evaluation.feedback,
        revision: evaluation.revision,
        thread: thread.slice(-4),
        question: cmd.question,
      },
      () => ({
        reply:
          "Compare your first step with the question. Which assumption are you relying on?",
      }),
      "fast",
      { stage: "hint" },
    );
    updated.thread = [...thread, { question: cmd.question, reply }].slice(-12);
  }
  await db.transaction(async (tx) => {
    await lockRoom(tx, room);
    const [saved] = await tx
      .update(answers)
      .set({ evaluation: updated })
      .where(
        and(
          own,
          sql`${answers.evaluation} = ${JSON.stringify(evaluation)}::jsonb`,
        ),
      )
      .returning();
    if (!saved) staleRoom();
  });
}
