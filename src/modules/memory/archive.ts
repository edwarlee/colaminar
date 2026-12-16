import { and, eq, inArray, desc } from "drizzle-orm";
import type { DB } from "@/db";
import { activityFor } from "../session-engine/activity";
import { answerKey } from "../session-engine/answer-keys";
import { memories, links, insights, answers, rooms } from "@/db/schema";
import { Problem, type Profile, type RecordView } from "@/lib/contracts";

// The stored summary spans the group. Return only the requesting student's profile.
export async function archive(
  db: DB,
  me: Profile,
  ids?: string[],
): Promise<RecordView[]> {
  const uniqueIds = ids ? [...new Set(ids)] : undefined;
  if (me.guest && uniqueIds?.length !== 1)
    throw new Problem("Claim your account to browse Memories.", 403);
  const query = db
    .select({
      summary: memories.summary,
      personal: links.personal,
      id: memories.id,
      created: memories.created,
      // The viewer's own discussion evaluation. Nobody else's is ever joined.
      discussion: insights.insight,
    })
    .from(links)
    .innerJoin(memories, eq(links.memory, memories.id))
    .leftJoin(
      insights,
      and(eq(insights.room, memories.room), eq(insights.user, me.id)),
    )
    .where(
      and(
        eq(links.user, me.id),
        uniqueIds ? inArray(links.memory, uniqueIds) : undefined,
      ),
    )
    .orderBy(desc(memories.created));
  const data = uniqueIds ? await query : await query.limit(200);
  if (uniqueIds && data.length !== uniqueIds.length)
    throw new Problem("Memory unavailable.", 404);
  const mask = (id: string) => (id === me.id ? me.id : "peer");
  return data.map(({ summary, personal, id, created, discussion }) => ({
    id,
    date: created.toISOString(),
    summary: {
      ...summary,
      peer_explanations: summary.peer_explanations.map((item) => ({
        ...item,
        explainer_user_id: mask(item.explainer_user_id),
        listener_user_ids: item.listener_user_ids.map(mask),
      })),
      participant_profiles: [personal],
    },
    discussion,
  }));
}

// Keep submitted answers out of archive listings, shared summaries and future prompts.
export async function memoryDetail(db: DB, me: Profile, id: string) {
  const [record] = await archive(db, me, [id]);
  const rows = await db
    .select({
      plan: rooms.plan,
      answerKeys: rooms.answerKeys,
      idx: answers.idx,
      answer: answers.answer,
      evaluation: answers.evaluation,
    })
    .from(memories)
    .innerJoin(rooms, eq(memories.room, rooms.id))
    .innerJoin(
      answers,
      and(eq(answers.room, rooms.id), eq(answers.user, me.id)),
    )
    .where(eq(memories.id, id));
  const reviews: NonNullable<RecordView["reviews"]> = {};
  for (const row of rows) {
    const { idx, answer, evaluation } = row;
    const concept = row.plan.concepts[idx];
    if (!concept || !answer || !evaluation?.feedback) continue;
    const key = answerKey(row);
    reviews["c" + (idx + 1)] = {
      question: concept.question,
      answer,
      verdict: evaluation.feedback.verdict,
      options: key ? concept.options : undefined,
      correctAnswer: key?.answer,
      revision: evaluation.revision,
    };
  }
  const [session] = await db
    .select({ room: memories.room })
    .from(memories)
    .where(eq(memories.id, id));
  const activity = session ? await activityFor(db, session.room, me.id) : [];
  return [{ ...record, reviews, activity }];
}
