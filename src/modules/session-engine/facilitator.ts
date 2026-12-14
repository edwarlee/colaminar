import { planSchema, type Memory, type Mode } from "@/lib/contracts";
import { structured } from "@/lib/ai/models";
import { prompts } from "@/lib/ai/prompts";
import { textLimits } from "@/lib/config/limits";
import type { Answer } from "@/db/schema";

export function buildPlan(
  topic: string,
  source: string,
  previous: Memory[],
  mode: Mode,
  problemCount: number,
) {
  const review = previous
    .flatMap((m) => m.participant_profiles.flatMap((p) => p.weaknesses))
    .slice(0, 3);
  // Skip the [file · page] labels that mark uploaded material.
  const excerpt = source
    .replace(/^\[[^\]\n]*\]$/gm, "")
    .split(/\n|(?<=[.!?])\s+/)
    .find((s) => s.length > 10)
    ?.slice(0, 180);
  return structured(
    planSchema(problemCount),
    prompts.plan,
    {
      topic,
      mode,
      problemCount,
      material: source.slice(0, textLimits.material),
      previous: previous.map((m) => ({
        review: m.participant_profiles,
        qa: m.qa_pairs,
      })),
    },
    () => ({
      subject: topic,
      subject_tags: topic
        .toLowerCase()
        .split(/[, :]+/)
        .filter((s) => s.length > 3)
        .slice(0, 3),
      concepts: Array.from(
        { length: problemCount },
        (_, i) =>
          [
            {
              name: review.length
                ? "Review · " + review[0].slice(0, 80)
                : "Core idea",
              difficulty: "introductory",
            },
            { name: "Worked example", difficulty: "intermediate" },
            { name: "Limits and assumptions", difficulty: "advanced" },
          ][i] ?? { name: "Application " + (i - 2), difficulty: "advanced" },
      ),
    }),
    "fast",
    { stage: "plan" },
  ).then((plan) => ({
    ...plan,
    mode,
    concepts: plan.concepts.map((item, i) => ({
      ...item,
      intro: i === 1 && excerpt ? "From your notes: " + excerpt : "",
      question: "",
    })),
  }));
}

export function mastery(rows: Pick<Answer, "check">[]) {
  const checks = rows.filter((a) => a.check);
  return checks.length
    ? checks.filter((a) => a.check === "Got it").length / checks.length
    : 0;
}
