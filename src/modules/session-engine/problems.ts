import { z } from "zod";
import type { AnswerKey, StudyRoom } from "@/db/schema";
import { structured } from "@/lib/ai/models";
import { prompts } from "@/lib/ai/prompts";
import { config } from "@/lib/config/server";
import { Problem, type Concept, type Format, type Plan } from "@/lib/contracts";
import { hasUsableProblem, isProblemText } from "@/lib/math";
import { keySchema, resolveKey } from "./answer-keys";
import { excerpts } from "./context";

const text = z.string().trim().min(1).max(2400).refine(isProblemText);
function questionSchema(format: Format) {
  const multiple = format === "Multiple choice";
  const short = format === "Short answer";
  return z
    .object({
      intro: text,
      question: text,
      options: z
        .array(text)
        .min(multiple ? 4 : 0)
        .max(short ? 0 : 4),
      key: multiple ? keySchema : short ? z.null() : keySchema.nullable(),
    })
    .refine(({ options, key }) =>
      key === null
        ? options.length === 0
        : options.length === 4 && new Set(options).size === 4,
    );
}

export function editAgenda(
  plan: Plan,
  items: Pick<Concept, "name" | "difficulty" | "format">[],
  minutes: number,
): Plan {
  const used = new Set<number>();
  return {
    ...plan,
    minutes,
    concepts: items.map((item) => {
      const matchIndex = plan.concepts.findIndex(
        (c, i) =>
          !used.has(i) &&
          c.name === item.name &&
          c.difficulty === item.difficulty &&
          (c.format ?? "Auto") === (item.format ?? "Auto"),
      );
      if (matchIndex >= 0) {
        used.add(matchIndex);
        return plan.concepts[matchIndex];
      }
      return { ...item, question: "", intro: "" };
    }),
  };
}

export function problemInput(
  room: Pick<StudyRoom, "plan" | "title" | "source" | "spotlight">,
  index: number,
  format: Format,
  practice?: Concept["practice"],
  mastery?: number,
) {
  const { name, difficulty } = room.plan.concepts[index];
  return {
    topic: room.title,
    mode: room.plan.mode,
    minutes: room.plan.minutes,
    target: { name, difficulty },
    format,
    purpose: practice ?? "Diagnostic",
    groupMastery: mastery,
    misconceptions: room.spotlight?.misconceptions ?? [],
    material: excerpts(room.source, name + " " + room.title),
    previous: room.plan.concepts
      .slice(0, index + 1)
      .slice(-8)
      .filter(hasUsableProblem)
      .map((c) => c.question.slice(0, 400)),
  };
}

export async function makeProblem(
  room: Pick<StudyRoom, "plan" | "title" | "source" | "spotlight">,
  index: number,
  format: Format,
  practice?: Concept["practice"],
  mastery?: number,
): Promise<{ concept: Concept; key?: AnswerKey }> {
  const target = room.plan.concepts[index];
  const { name, difficulty } = target;
  const input = problemInput(room, index, format, practice, mastery);
  const exam = room.plan.mode === "Exam";
  const multiple = format === "Multiple choice";
  // Keep generation, format retries and verification inside the room lock.
  const signal = AbortSignal.timeout(110_000);
  let rejected: string | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const { key, ...result } = await structured(
      questionSchema(format),
      prompts.problem,
      { ...input, rejectedQuestionToAvoid: rejected },
      () => ({
        intro: exam
          ? "Work independently and justify your reasoning."
          : isProblemText(target.intro)
            ? target.intro
            : "Explain the idea in everyday language before using a formula.",
        question: multiple
          ? "Which approach would best test an explanation of " +
            name +
            " in " +
            room.title +
            "?"
          : practice === "Verification"
            ? "Apply " +
              name +
              " in a new setting. Which assumptions still hold?"
            : practice === "Simpler"
              ? "Give the simplest example of " + name + " you can think of."
              : "How would you " +
                (exam ? "justify" : "illustrate") +
                " " +
                name +
                " for " +
                room.title +
                "? Give an example and explain your reasoning.",
        key: multiple
          ? {
              correct: "B" as const,
              explanation:
                "A limiting case lets you check a prediction against a known result.",
              hint: "What should happen in the simplest possible case?",
            }
          : null,
        options: multiple
          ? [
              "Repeat the definition",
              "Check a limiting case",
              "Assume the conclusion",
              "Ignore the assumptions",
            ]
          : [],
      }),
      "reasoning",
      { signal, problemStage: "draft" },
    );
    if (config.ai) {
      // Send only what students see. Never prime the solver with the key or hint.
      const { verdict } = await structured(
        z.object({
          solution: text,
          verdict: z.enum(["A", "B", "C", "D", "Short", "Invalid"]),
        }),
        prompts.verifyProblem,
        result,
        null,
        "reasoning",
        { signal, temperature: 0.2, problemStage: "verify" },
      );
      if (verdict !== (key?.correct ?? "Short")) {
        rejected = result.question;
        continue;
      }
    }
    return {
      concept: { name, difficulty, format, practice, ...result },
      key: key ? resolveKey(result.options, key) : undefined,
    };
  }
  throw new Problem(
    "Could not verify a question. Try generating another one.",
    502,
  );
}
