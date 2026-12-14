import { z } from "zod";
import type { Answer, AnswerKey, StudyRoom } from "@/db/schema";
import {
  Problem,
  feedbackSchema,
  type Feedback,
  type Pairing,
} from "@/lib/contracts";
import { structured } from "@/lib/ai/models";
import { prompts } from "@/lib/ai/prompts";
import { config } from "@/lib/config/server";
import { recoverKey } from "./answer-keys";

type Submission = Pick<Answer, "user" | "answer" | "level">;
type Evaluation = Pairing["evaluations"][number];

export function choiceFeedback(key: AnswerKey, answer: string): Feedback {
  const correct = answer === key.answer;
  return {
    verdict: correct ? "Correct" : "Incorrect",
    reason: key.explanation,
    hint: key.hint,
  };
}

function evaluate(entry: Submission, feedback: Feedback): Evaluation {
  const score = {
    Correct: 1,
    "Partially correct": 0.5,
    Incorrect: 0,
    "Self-review": (entry.level ?? 0) / 5,
  };
  return {
    user_id: entry.user,
    feedback,
    mastery_estimate: score[feedback.verdict],
    understood_points: [],
    misconceptions: [],
  };
}

export function gradeChoice(entry: Submission, key: AnswerKey) {
  if (!entry.answer)
    throw new Problem("Wait for everyone to submit before grading.");
  return evaluate(entry, choiceFeedback(key, entry.answer));
}

// A short answer requires model judgment. The model never handles database IDs,
// chooses speakers or writes shared text from individual feedback.
export async function reviewUnkeyed(
  room: Pick<StudyRoom, "plan" | "idx">,
  entries: Submission[],
): Promise<{ evaluations: Evaluation[]; key?: AnswerKey }> {
  const concept = room.plan.concepts[room.idx];
  if (!config.ai) {
    return {
      evaluations: entries.map((entry) =>
        evaluate(entry, {
          verdict: "Self-review",
          reason: "Practice mode cannot grade this answer.",
          hint: "Which assumption supports your first step?",
        }),
      ),
    };
  }
  if (concept.options?.length) {
    const key = await recoverKey(concept);
    return {
      key,
      evaluations: entries.map((entry) => gradeChoice(entry, key)),
    };
  }
  const labels = entries.map((_, i) => "s" + (i + 1));
  const grade = feedbackSchema.extend({
    verdict: z.enum(["Correct", "Partially correct", "Incorrect"]),
  });
  const result = await structured(
    z.object({ grades: z.record(z.enum(labels), grade) }),
    prompts.review,
    {
      mode: room.plan.mode ?? "Learn",
      concept: concept.name,
      intro: concept.intro,
      question: concept.question,
      answers: Object.fromEntries(
        entries.map((entry, i) => [labels[i], entry.answer]),
      ),
    },
    null,
    "reasoning",
    { temperature: 0.2, stage: "grade" },
  );
  return {
    evaluations: entries.map((entry, i) =>
      evaluate(entry, result.grades[labels[i]]),
    ),
  };
}

export function selectSpotlight(
  entries: Submission[],
  evaluations: Evaluation[],
): StudyRoom["spotlight"] {
  if (entries.length < 2) return null;
  const verdicts = new Map(
    evaluations.map((e) => [e.user_id, e.feedback.verdict]),
  );
  // Only use confidence to break ties or for ungraded offline practice.
  const best = entries
    .filter((entry) => {
      const verdict = verdicts.get(entry.user);
      if (verdict === "Correct") return true;
      return (
        verdict === "Self-review" &&
        (entry.level ?? 0) >= 3 &&
        !/^\s*(i don.t know|no idea|unsure|idk)/i.test(entry.answer ?? "")
      );
    })
    .sort((a, b) => (b.level ?? 0) - (a.level ?? 0))[0];
  const explainer = best?.user ?? null;
  return {
    explainer,
    partners: entries.map((e) => e.user).filter((id) => id !== explainer),
    cue: explainer
      ? "Explain the step that led to your answer. Ask a partner to restate it in their own words."
      : "What do you know for certain? Try a simpler case together and compare your first steps.",
    misconceptions: [],
  };
}
