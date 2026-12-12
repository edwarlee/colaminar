import { z } from "zod";
import type { StudyRoom } from "@/db/schema";
import { structured } from "@/lib/ai/models";
import { prompts } from "@/lib/ai/prompts";
import type { Concept, Format, Plan } from "@/lib/contracts";
import { hasUsableProblem, isProblemText } from "@/lib/math";
import { excerpts } from "./context";

const text = z.string().trim().min(1).max(2400).refine(isProblemText);
const question = z.object({
  intro: text,
  question: text,
  options: z.array(text).max(4),
});

export function editAgenda(
  plan: Plan,
  items: Pick<Concept, "name" | "difficulty" | "format">[],
  minutes: number,
): Plan {
  return {
    ...plan,
    minutes,
    concepts: items.map((item) => {
      const same = plan.concepts.find(
        (c) =>
          c.name === item.name &&
          c.difficulty === item.difficulty &&
          c.format === item.format,
      );
      return same ?? { ...item, question: "", intro: "" };
    }),
  };
}

export async function makeProblem(
  room: Pick<StudyRoom, "plan" | "title" | "source" | "spotlight">,
  index: number,
  format: Format,
  practice?: Concept["practice"],
  mastery?: number,
): Promise<Concept> {
  const target = room.plan.concepts[index];
  const { name, difficulty } = target;
  const exam = room.plan.mode === "Exam";
  const multiple = format === "Multiple choice";
  const schema = question.refine(({ options }) => {
    if (!options.length) return !multiple;
    return (
      format !== "Short answer" &&
      options.length === 4 &&
      new Set(options).size === 4
    );
  });
  const result = await structured(
    schema,
    prompts.problem,
    {
      topic: room.title,
      mode: room.plan.mode,
      minutes: room.plan.minutes,
      target: { name, difficulty },
      format,
      purpose: practice ?? "Diagnostic",
      groupMastery: mastery,
      misconceptions: room.spotlight?.misconceptions,
      material: excerpts(room.source, name + " " + room.title),
      previous: room.plan.concepts
        .slice(0, index + 1)
        .slice(-8)
        .filter(hasUsableProblem)
        .map((c) => c.question.slice(0, 400)),
    },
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
          ? "Apply " + name + " in a new setting. Which assumptions still hold?"
          : practice === "Simpler"
            ? "Give the simplest example of " + name + " you can think of."
            : "How would you " +
              (exam ? "justify" : "illustrate") +
              " " +
              name +
              " for " +
              room.title +
              "? Give an example and explain your reasoning.",
      options: multiple
        ? [
            "Repeat the definition",
            "Check a limiting case",
            "Assume the conclusion",
            "Ignore the assumptions",
          ]
        : [],
    }),
  );
  return { name, difficulty, format, practice, ...result };
}
