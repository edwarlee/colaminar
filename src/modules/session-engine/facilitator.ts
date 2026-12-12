import {
  planSchema,
  pairingSchema,
  type Memory,
  type Plan,
} from "@/lib/contracts";
import { structured } from "@/lib/ai/models";
import { prompts } from "@/lib/ai/prompts";
import { textLimits } from "@/lib/config/limits";
import type { Answer, StudyRoom } from "@/db/schema";

export function buildPlan(topic: string, source: string, previous: Memory[]) {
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
      material: source.slice(0, textLimits.material),
      previous: previous.map((m) => ({
        review: m.participant_profiles,
        qa: m.qa_pairs,
      })),
    },
    () =>
      ({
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
            intro: review.length
              ? "Start with a point from your previous session."
              : "Explain the idea in everyday language before using a formula.",
            question:
              "How would you explain " +
              (review[0] ?? topic) +
              " to a classmate who is new to it?",
          },
          {
            name: "Worked example",
            difficulty: "intermediate",
            intro: excerpt
              ? "From your notes: " + excerpt
              : "Choose an example with just enough detail to test the idea.",
            question:
              "How would you apply " +
              topic +
              " to a specific example? Show your reasoning.",
          },
          {
            name: "Limits and assumptions",
            difficulty: "advanced",
            intro: "Change one condition of your example.",
            question:
              "When might your approach to " + topic + " fail, and why?",
          },
        ],
      }) satisfies Plan,
  );
}
export function chooseExplainer(room: StudyRoom, submissions: Answer[]) {
  const valid = submissions.filter((a) => a.answer);
  const ids = valid.map((a) => a.user);
  const schema = pairingSchema.refine(
    (p) =>
      (p.explainer === null || ids.includes(p.explainer)) &&
      p.partners.every((id) => ids.includes(id)) &&
      ids.every((id) => p.evaluations.some((e) => e.user_id === id)),
  );
  return structured(
    schema,
    prompts.pair,
    {
      concept: room.plan.concepts[room.idx],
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
