import { memorySchema, pairingSchema } from "@/lib/contracts";
import { structured } from "@/lib/ai/models";
import { prompts } from "@/lib/ai/prompts";
import type {
  Answer,
  Participant,
  StudyRoom,
  events,
  messages,
} from "@/db/schema";
import { mastery } from "../session-engine/facilitator";

export async function synthesizeMemory(
  room: StudyRoom,
  members: Participant[],
  rows: Answer[],
  chat: (typeof messages.$inferSelect)[],
  log: (typeof events.$inferSelect)[],
) {
  const concepts = room.plan.concepts.slice(0, room.idx + 1).map((c, i) => ({
    ...c,
    concept_id: "c" + (i + 1),
    group_mastery_score: mastery(rows.filter((a) => a.idx === i)),
  }));
  const ids = members.map((m) => m.user);
  const schema = memorySchema.refine(
    (m) =>
      ids.every((id) => m.participant_profiles.some((p) => p.user_id === id)) &&
      m.participant_profiles.length === ids.length &&
      concepts.every((c) =>
        m.concepts_covered.some((x) => x.concept_id === c.concept_id),
      ),
  );
  const generated = await structured(
    schema,
    prompts.memory,
    {
      title: room.title,
      subject: room.plan.subject,
      subject_tags: room.plan.subject_tags,
      concepts,
      ids,
      submissions: rows.map(
        ({ user, idx, answer, level, check, takeaway, evaluation }) => ({
          user,
          idx,
          answer,
          level,
          check,
          takeaway,
          evaluation,
        }),
      ),
      chat: chat.map(({ author, kind, text }) => ({ author, kind, text })),
      pairings: log.filter((e) => e.type === "pair").map((e) => e.payload),
    },
    () => ({
      schema_version: "v1" as const,
      subject: room.plan.subject,
      subject_tags: room.plan.subject_tags,
      session_title: room.title,
      concepts_covered: concepts.map(({ question, intro, ...c }) => ({
        ...c,
        key_takeaway: intro,
      })),
      qa_pairs: concepts.map((c) => ({
        concept_id: c.concept_id,
        question: c.question,
        ideal_answer:
          "Practice prompt. Revisit this question with a classmate to check your reasoning.",
        misconceptions_resolved: [],
      })),
      peer_explanations: log
        .filter((e) => e.type === "pair")
        .flatMap((e) => {
          const p = pairingSchema.omit({ evaluations: true }).parse(e.payload);
          return p.explainer
            ? [
                {
                  concept_id: "c" + (e.idx + 1),
                  explainer_user_id: p.explainer,
                  listener_user_ids: p.partners,
                  explanation_summary: p.cue,
                  effectiveness: "Not assessed",
                },
              ]
            : [];
        }),
      participant_profiles: ids.map((user) => {
        const personal = rows.filter((a) => a.user === user);
        const strengths: string[] = [];
        const weaknesses: string[] = [];
        for (const response of personal) {
          // A check-in takes precedence over the student's initial confidence.
          const understood = response.check
            ? response.check === "Got it"
            : (response.level ?? 0) >= 4;
          const topics = understood ? strengths : weaknesses;
          topics.push(concepts[response.idx].name + " · " + room.title);
        }
        return {
          user_id: user,
          strengths,
          weaknesses,
          recommended_next_topics: weaknesses.length
            ? weaknesses
            : ["Apply " + room.title + " to a new example"],
        };
      }),
    }),
  );
  return {
    ...generated,
    concepts_covered: concepts.map((c) => {
      const note = generated.concepts_covered.find(
        (item) => item.concept_id === c.concept_id,
      )!;
      return {
        ...note,
        name: c.name,
        difficulty: c.difficulty,
        group_mastery_score: c.group_mastery_score,
      };
    }),
  };
}
