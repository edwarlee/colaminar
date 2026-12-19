import { z } from "zod";
import { memorySchema, pairingSchema } from "@/lib/contracts";
import { structured } from "@/lib/ai/models";
import { prompts } from "@/lib/ai/prompts";
import type {
  Answer,
  Participant,
  StudyRoom,
  events,
  messages,
  summaries,
} from "@/db/schema";
import { answerKey } from "../session-engine/answer-keys";
import { mastery } from "../session-engine/facilitator";

// Ask only for prose. The server already knows the IDs, questions, pairings and scores.
export const memoryChatLimit = 80;
const fields = memorySchema.shape;
const review = fields.qa_pairs.element
  .pick({
    ideal_answer: true,
    misconceptions_resolved: true,
  })
  .extend({
    key_takeaway: fields.concepts_covered.element.shape.key_takeaway,
    peer_explanation: fields.peer_explanations.element
      .pick({
        explanation_summary: true,
        effectiveness: true,
      })
      .nullish(),
  });
const profile = fields.participant_profiles.element.omit({ user_id: true });
const pairing = pairingSchema.omit({ evaluations: true });

export async function synthesizeMemory(
  room: Pick<StudyRoom, "plan" | "idx" | "title" | "answerKeys">,
  members: Pick<Participant, "user">[],
  rows: Answer[],
  chat: (typeof messages.$inferSelect)[],
  log: (typeof events.$inferSelect)[],
  discussion: (typeof summaries.$inferSelect)[] = [],
) {
  const concepts = room.plan.concepts.slice(0, room.idx + 1).map((c, i) => {
    const checked = rows.filter((a) => a.idx === i && a.check);
    return {
      ...c,
      concept_id: "c" + (i + 1),
      group_mastery_score: mastery(checked),
      check_in_count: checked.length,
    };
  });
  const pairs = new Map(
    log
      .filter((e) => e.type === "pair")
      .map((e) => [e.idx, pairing.parse(e.payload)]),
  );
  // The aliases exist only for this call. Never assign a private profile by output order.
  const aliases = new Map(members.map(({ user }, i) => [user, "s" + (i + 1)]));
  const student = (id: string | null) => (id ? aliases.get(id) : undefined);
  // Omit fields we already have or cannot use, including the key's private hint.
  const keys = concepts.map((_, idx) => answerKey({ ...room, idx }));
  const reviews: Record<
    string,
    z.ZodType<
      Omit<z.infer<typeof review>, "ideal_answer"> & { ideal_answer?: string }
    >
  > = {};
  for (const [i, concept] of concepts.entries()) {
    const shape = keys[i] ? review.omit({ ideal_answer: true }) : review;
    reviews[concept.concept_id] = pairs.get(i)?.explainer
      ? shape
      : shape.omit({ peer_explanation: true });
  }
  const schema = z.object({
    concepts: z.object(reviews),
    students: z.record(z.enum([...aliases.values()]), profile),
  });
  const generated = await structured(
    schema,
    prompts.memory +
      " Check-ins and confidence are self-reports. Never infer mastery from them or override graded answers and revisions with them.",
    {
      title: room.title,
      subject: room.plan.subject,
      concepts: concepts.map(({ concept_id, name, question, options }, i) => ({
        concept_id,
        name,
        question,
        options: keys[i] ? undefined : options,
        gradedAnswer: keys[i]?.answer,
      })),
      students: [...aliases.values()],
      // Students the host removed have no label and stay out of the Memory.
      submissions: rows
        .filter(({ user }) => aliases.has(user))
        .map(({ user, idx, answer, level, check, takeaway, evaluation }) => ({
          student: student(user),
          concept_id: concepts[idx].concept_id,
          answer,
          level,
          check,
          takeaway,
          evaluation: evaluation && {
            verdict: evaluation.feedback?.verdict,
            understood_points: evaluation.understood_points,
            misconceptions: evaluation.misconceptions,
            mastery_estimate: evaluation.mastery_estimate,
            revision: evaluation.revision,
          },
        })),
      // Older rooms stored speech as messages. Spoken discussion now arrives condensed.
      chat: chat
        .filter(
          (m) =>
            (m.kind === "human" || m.kind === "ai") &&
            (!m.author || aliases.has(m.author)),
        )
        .slice(-memoryChatLimit)
        .map(({ author, kind, text }) => ({
          author: student(author),
          kind,
          text: text.slice(0, 1000),
        })),
      discussion: discussion.map(({ idx, summary }) => ({
        concept_id: concepts[idx]?.concept_id,
        topics: summary.topics,
        open_questions: summary.open_questions,
        students: Object.fromEntries(
          Object.entries(summary.students).flatMap(([user, note]) => {
            const label = student(user);
            return label ? [[label, note]] : [];
          }),
        ),
      })),
      pairings: [...pairs].map(([idx, p]) => ({
        concept_id: concepts[idx].concept_id,
        ...p,
        explainer: student(p.explainer) ?? null,
        partners: p.partners.map(student),
      })),
    },
    () => ({
      concepts: Object.fromEntries(
        concepts.map((c, i) => {
          const pair = pairs.get(i);
          return [
            c.concept_id,
            {
              key_takeaway: c.intro.trim() || c.name,
              ideal_answer:
                "Practice prompt. Revisit this question with a classmate to check your reasoning.",
              misconceptions_resolved: [],
              peer_explanation: pair?.explainer
                ? {
                    explanation_summary: pair.cue,
                    effectiveness: "Not assessed",
                  }
                : null,
            },
          ];
        }),
      ),
      students: Object.fromEntries(
        [...aliases].map(([user, alias]) => {
          const strengths: string[] = [];
          const weaknesses: string[] = [];
          for (const response of rows.filter((a) => a.user === user)) {
            const target = concepts[response.idx];
            if (!target) continue;
            const evaluation = response.evaluation;
            const verdict =
              evaluation?.revision?.feedback.verdict ??
              evaluation?.feedback?.verdict;
            const graded = verdict && verdict !== "Self-review";
            if (!graded && !response.check) continue;
            const understood = graded
              ? verdict === "Correct"
              : response.check === "Got it";
            const topics = understood ? strengths : weaknesses;
            if (topics.length < 24)
              topics.push((target.name + " · " + room.title).slice(0, 2400));
          }
          return [
            alias,
            {
              strengths: strengths.slice(0, 24),
              weaknesses: weaknesses.slice(0, 24),
              recommended_next_topics: weaknesses.length
                ? weaknesses.slice(0, 24)
                : [
                    ("Apply " + room.title + " to a new example").slice(
                      0,
                      2400,
                    ),
                  ],
            },
          ];
        }),
      ),
    }),
    "reasoning",
    {
      stage: "memory",
      temperature: 0.2,
      outputLimit: Math.min(
        9600,
        2200 + concepts.length * 330 + members.length * 240,
      ),
      signal: AbortSignal.timeout(
        Math.min(45000, 14000 + concepts.length * 1800 + members.length * 1200),
      ),
    },
  );

  return memorySchema.parse({
    schema_version: "v1",
    subject: room.plan.subject,
    subject_tags: room.plan.subject_tags,
    session_title: room.title,
    concepts_covered: concepts.map((c) => ({
      ...c,
      key_takeaway: generated.concepts[c.concept_id].key_takeaway,
    })),
    qa_pairs: concepts.flatMap(({ concept_id, question }, idx) => {
      if (!question.trim()) return [];
      // The completed Memory should agree with the grade students received.
      const key = keys[idx];
      const review = generated.concepts[concept_id];
      return [
        {
          concept_id,
          question,
          misconceptions_resolved: review.misconceptions_resolved,
          ideal_answer: key
            ? [key.answer, key.explanation].join("\n").slice(0, 2400)
            : review.ideal_answer,
        },
      ];
    }),
    peer_explanations: concepts.flatMap(({ concept_id }, idx) => {
      const pair = pairs.get(idx);
      const note = generated.concepts[concept_id].peer_explanation;
      return pair?.explainer && note
        ? [
            {
              concept_id,
              explainer_user_id: pair.explainer,
              listener_user_ids: pair.partners,
              ...note,
            },
          ]
        : [];
    }),
    participant_profiles: [...aliases].map(([user_id, alias]) => ({
      user_id,
      ...generated.students[alias],
    })),
  });
}
