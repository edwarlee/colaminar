import { and, eq, inArray, desc } from "drizzle-orm";
import type { DB } from "@/db";
import { memories, links, insights } from "@/db/schema";
import { Problem, type Profile, type RecordView } from "@/lib/contracts";

// The stored summary spans the group. Return only the requesting student's profile.
export async function archive(
  db: DB,
  me: Profile,
  ids?: string[],
): Promise<RecordView[]> {
  if (me.guest && ids?.length !== 1)
    throw new Problem("Claim your account to browse Memories.", 403);
  const data = await db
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
      and(eq(links.user, me.id), ids ? inArray(links.memory, ids) : undefined),
    )
    .orderBy(desc(memories.created));
  if (ids && data.length !== ids.length)
    throw new Problem("Memory unavailable.", 404);
  return data.map(({ summary, personal, id, created, discussion }) => ({
    id,
    date: created.toISOString(),
    summary: { ...summary, participant_profiles: [personal] },
    discussion,
  }));
}
