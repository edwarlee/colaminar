import { and, desc, eq, isNull, or } from "drizzle-orm";
import type { DB } from "@/db";
import { events, type StudyRoom } from "@/db/schema";
import { collectCalls } from "@/lib/ai/activity";
import { aiCall, type AiCall } from "@/lib/contracts";

export async function saveCalls(
  db: DB,
  room: StudyRoom,
  calls: AiCall[],
  author: string | null = null,
) {
  if (!calls.length) return;
  await db.insert(events).values(
    calls.map((payload) => ({
      room: room.id,
      phase: room.phase,
      idx: room.idx,
      type: "model_call",
      author,
      payload,
    })),
  );
}

export async function trackCalls<T>(
  db: DB,
  room: StudyRoom,
  task: () => Promise<T>,
  author: string | null = null,
) {
  const calls: AiCall[] = [];
  try {
    return await collectCalls(calls, task);
  } finally {
    // A telemetry write must never turn a committed study action into a failed one.
    await saveCalls(db, room, calls, author).catch(() =>
      console.warn("Could not save AI activity"),
    );
  }
}

// Call only after room membership or Memory access has been established.
export async function activityFor(db: DB, room: string, viewer: string) {
  const rows = await db
    .select({ payload: events.payload })
    .from(events)
    .where(
      and(
        eq(events.room, room),
        eq(events.type, "model_call"),
        or(isNull(events.author), eq(events.author, viewer)),
      ),
    )
    .orderBy(desc(events.id));
  return rows
    .flatMap(({ payload }) => {
      const call = aiCall.safeParse(payload);
      return call.success ? [call.data] : [];
    })
    .sort((a, b) => b.at - a.at);
}
