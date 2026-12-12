import {
  planSchema,
  pairingSchema,
  type Memory,
  type Mode,
} from "@/lib/contracts";
import { structured } from "@/lib/ai/models";
import { prompts } from "@/lib/ai/prompts";
import { textLimits } from "@/lib/config/limits";
import type { Answer, StudyRoom } from "@/db/schema";

export function buildPlan(
  topic: string,
  source: string,
  previous: Memory[],
  mode: Mode,
  minutes: number,
) {
  const review = previous
    .flatMap((m) => m.participant_profiles.flatMap((p) => p.weaknesses))
    .slice(0, 3);
  const excerpt = source
    .split(/\n|(?<=[.!?])\s+/)
    .find((s) => s.length > 10)
    ?.slice(0, 180);
  return structured(
    planSchema,
    prompts.plan,
    {
      topic,
      mode,
      minutes,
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
      concepts: [
        {
          name: review.length
            ? "Review · " + review[0].slice(0, 80)
            : "Core idea",
          difficulty: "introductory",
        },
        { name: "Worked example", difficulty: "intermediate" },
        { name: "Limits and assumptions", difficulty: "advanced" },
      ],
    }),
  ).then((plan) => ({
    ...plan,
    mode,
    minutes,
    concepts: plan.concepts.map((item, i) => ({
      ...item,
      intro: i === 1 && excerpt ? "From your notes: " + excerpt : "",
      question: "",
    })),
  }));
}
export function chooseExplainer(
  room: Pick<StudyRoom, "plan" | "idx">,
  submissions: Pick<Answer, "answer" | "user" | "level">[],
) {
  const valid = submissions.filter((a) => a.answer);
  const ids = valid.map((a) => a.user);
  const schema = pairingSchema.refine(
    (p) =>
      (p.explainer === null || ids.includes(p.explainer)) &&
      p.partners.every((id) => ids.includes(id)) &&
      p.evaluations.length === ids.length &&
      ids.every((id) => p.evaluations.some((e) => e.user_id === id)),
  );
  return structured(
    schema,
    prompts.pair,
    {
      concept: room.plan.concepts[room.idx],
      mode: room.plan.mode ?? "Learn",
      answers: valid.map((a) => ({
        user_id: a.user,
        answer: a.answer,
        confidence: a.level,
      })),
    },
    () => {
      const best = valid
        .filter(
          (a) => !/^\s*(i don.t know|no idea|unsure|idk)/i.test(a.answer!),
        )
        .sort((a, b) => b.level! - a.level!)[0];
      const explainer = best && best.level! >= 3 ? best.user : null;
      return {
        explainer,
        partners: ids.filter((id) => id !== explainer),
        cue: explainer
          ? "Walk the group through your first step. Ask a partner to restate it in their own words."
          : "What is one thing you know for certain? Try a smaller example together.",
        misconceptions: [],
        evaluations: valid.map((a) => ({
          user_id: a.user,
          feedback: {
            verdict: "Self-review" as const,
            reason: "Practice mode cannot grade your reasoning.",
            hint: "Which assumption supports your first step?",
          },
          understood_points: [],
          misconceptions: [],
          mastery_estimate: a.level! / 5,
        })),
      };
    },
  );
}
export function mastery(rows: Pick<Answer, "check">[]) {
  const checks = rows.filter((a) => a.check);
  return checks.length
    ? checks.filter((a) => a.check === "Got it").length / checks.length
    : 0;
}
