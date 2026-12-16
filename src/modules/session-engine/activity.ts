import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import type { DB } from "@/db";
import { summarizeCalls, type UsageReport } from "@/lib/usage";
import {
  events,
  links,
  memories,
  participants,
  type StudyRoom,
} from "@/db/schema";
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

function visibleCalls(viewer: string) {
  return and(
    eq(events.type, "model_call"),
    or(isNull(events.author), eq(events.author, viewer)),
  );
}

// Call only after room membership or Memory access has been established.
export async function activityFor(db: DB, room: string, viewer: string) {
  const rows = await db
    .select({ payload: events.payload })
    .from(events)
    .where(and(eq(events.room, room), visibleCalls(viewer)))
    .orderBy(desc(events.id));
  return rows
    .flatMap(({ payload }) => {
      const call = aiCall.safeParse(payload);
      return call.success ? [call.data] : [];
    })
    .sort((a, b) => b.at - a.at);
}

// Return aggregates only. A room can be both a membership and a linked Memory.
export async function usageFor(db: DB, viewer: string): Promise<UsageReport> {
  const joined = db
    .select({ id: participants.room })
    .from(participants)
    .where(eq(participants.user, viewer));
  const saved = db
    .select({ id: memories.room })
    .from(links)
    .innerJoin(memories, eq(memories.id, links.memory))
    .where(eq(links.user, viewer));
  const rows = await db
    .select({ room: events.room, payload: events.payload })
    .from(events)
    .where(
      and(
        visibleCalls(viewer),
        or(inArray(events.room, joined), inArray(events.room, saved)),
      ),
    );
  const sessions = new Set<string>();
  const calls: AiCall[] = [];
  for (const row of rows) {
    const call = aiCall.safeParse(row.payload);
    if (!call.success) continue;
    sessions.add(row.room);
    calls.push(call.data);
  }
  const models = Array.from(
    Map.groupBy(calls, (call) => call.model),
    ([model, group]) => ({ model, usage: summarizeCalls(group) }),
  );
  const tasks = Array.from(
    Map.groupBy(calls, (call) => call.stage),
    ([stage, group]) => ({ stage, requests: group.length }),
  );
  return {
    total: summarizeCalls(calls),
    sessions: sessions.size,
    models: models.sort(
      (a, b) => (b.usage.tokens ?? 0) - (a.usage.tokens ?? 0),
    ),
    tasks: tasks.sort((a, b) => b.requests - a.requests),
  };
}
