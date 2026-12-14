import { createHash } from "node:crypto";
import { z } from "zod";
import type { AnswerKey, StudyRoom } from "@/db/schema";
import { Problem, type Concept, type Plan } from "@/lib/contracts";
import { isProblemText } from "@/lib/math";
import { structured } from "@/lib/ai/models";
import { prompts } from "@/lib/ai/prompts";

const detail = z.string().trim().min(1).max(900).refine(isProblemText);
export const keySchema = z.object({
  correct: z.enum(["A", "B", "C", "D"]),
  explanation: detail,
  hint: detail,
});

// Resolve the letter once. Submissions store the exact option text.
export function resolveKey(
  options: string[],
  key: z.infer<typeof keySchema>,
): AnswerKey {
  if (options.length !== 4 || new Set(options).size !== 4)
    throw new Problem("Regenerate this question with four distinct choices.");
  const { correct, ...details } = key;
  return { answer: options["ABCD".indexOf(correct)], ...details };
}

// Positions change during agenda edits and practice insertions. A key is valid
// only for the same question and ordered choices, independent of its position.
function keyId(item: Concept) {
  return createHash("sha256")
    .update(JSON.stringify([item.name, item.question, item.options]))
    .digest("hex");
}

export function answerKey(
  room: Pick<StudyRoom, "plan" | "idx" | "answerKeys">,
) {
  const item = room.plan.concepts[room.idx];
  if (!item.options?.length) return;
  const key = room.answerKeys[keyId(item)];
  if (key && item.options.includes(key.answer)) return key;
}

export function keysForPlan(
  plan: Plan,
  existing: StudyRoom["answerKeys"],
  added?: { concept: Concept; key?: AnswerKey },
) {
  const keys: StudyRoom["answerKeys"] = {};
  for (const item of plan.concepts) {
    if (!item.options?.length) continue;
    const id = keyId(item);
    if (existing[id]) keys[id] = existing[id];
  }
  if (added?.key) keys[keyId(added.concept)] = added.key;
  return keys;
}

// Old rooms may already have submissions. Recover the key without sending
// any student's selection or confidence to the model.
export async function recoverKey(concept: Concept) {
  const key = await structured(
    keySchema,
    prompts.recoverKey,
    {
      concept: concept.name,
      intro: concept.intro,
      question: concept.question,
      options: concept.options,
    },
    null,
    "reasoning",
    { temperature: 0.2, stage: "grade" },
  );
  return resolveKey(concept.options ?? [], key);
}
