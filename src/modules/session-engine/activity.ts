import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { summarizeCalls, usageTotals, type UsageReport } from "@/lib/usage";
import {
  aiBaseline,
  aiUsage,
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

// Material processing and unsuccessful room creation have no room event.
export async function saveUnassigned(db: DB, calls: AiCall[]) {
  if (!calls.length) return;
  await db
    .insert(aiUsage)
    .values(calls.map((payload) => ({ payload })))
    .catch(() => console.warn("Could not save unassigned AI activity"));
}

export async function trackMaterial<T>(db: DB, task: () => Promise<T>) {
  const calls: AiCall[] = [];
  try {
    return await collectCalls(calls, task);
  } finally {
    await saveUnassigned(db, calls);
  }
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
    await saveCalls(db, room, calls, author).catch(async () => {
      console.warn("Could not save room AI activity");
      await saveUnassigned(db, calls);
    });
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
  return aggregateUsage(
    db,
    and(
      visibleCalls(viewer),
      or(inArray(events.room, joined), inArray(events.room, saved)),
    ),
  );
}

// Public report: group in PostgreSQL so no user, room or individual request leaves the database.
export async function siteUsage(db: DB): Promise<UsageReport> {
  const [baseline] = await db
    .select()
    .from(aiBaseline)
    .where(eq(aiBaseline.provider, "nebius"));
  return aggregateUsage(db, undefined, baseline);
}

async function aggregateUsage(
  db: DB,
  filter: ReturnType<typeof and>,
  baseline?: typeof aiBaseline.$inferSelect,
): Promise<UsageReport> {
  const source = filter ? events : aiUsage;
  const session = filter ? events.room : aiUsage.session;
  // Billing supplies the earlier token counts. Keep all recorded request,
  // task, session and reasoning statistics, including those before the cutoff.
  const later = baseline
    ? sql`filter (where (${source.payload}->>'at')::bigint > ${baseline.through.getTime()})`
    : sql``;
  const tokenSum = (field: "input" | "output" | "cached") =>
    sql<
      number | null
    >`sum((${source.payload}->>${field})::bigint) ${later}`.mapWith(Number);
  const model = sql<string | null>`${source.payload}->>'model'`;
  const stage = sql<AiCall["stage"] | null>`${source.payload}->>'stage'`;
  const rows = await db
    .select({
      model,
      stage,
      sessions: sql<number>`count(distinct ${session})::int`,
      failed: sql<number>`count(${source.payload}->>'failure')::int`,
      cached: tokenSum("cached"),
      requests: sql<number>`count(*)::int`,
      input: tokenSum("input"),
      output: tokenSum("output"),
      thinking: sql<
        number | null
      >`sum((${source.payload}->>'thinking')::bigint)`.mapWith(Number),
      thinkingReports: sql<number>`count(${source.payload}->>'thinking')::int`,
      partial: sql<boolean>`count(${source.payload}->>'input') < count(*) or count(${source.payload}->>'output') < count(*)`,
    })
    .from(source)
    .where(filter)
    .groupBy(sql`grouping sets ((), (${model}), (${stage}))`);
  const models: UsageReport["models"] = [];
  const tasks: UsageReport["tasks"] = [];
  let summary;
  for (const { model, stage, sessions, failed, cached, ...counts } of rows) {
    if (model) models.push({ model, usage: usageTotals(counts), cached });
    else if (stage) tasks.push({ stage, requests: counts.requests });
    else {
      summary = { sessions, total: usageTotals(counts), failed, cached };
    }
  }
  if (!summary) throw new Error("Missing usage totals");
  if (baseline) {
    // Provider billing omits the vendor prefix used in the inference API.
    for (const row of baseline.models) {
      let entry = models.find(
        ({ model }) => model === row.model || model.endsWith("/" + row.model),
      );
      if (!entry) {
        entry = { model: row.model, cached: null, usage: summarizeCalls([]) };
        models.push(entry);
      }
      const input = row.input + row.cached;
      for (const usage of [entry.usage, summary.total]) {
        usage.input = (usage.input ?? 0) + input;
        usage.output = (usage.output ?? 0) + row.output;
        usage.tokens = usage.input + usage.output;
      }
      entry.cached = (entry.cached ?? 0) + row.cached;
      summary.cached = (summary.cached ?? 0) + row.cached;
    }
  }
  return {
    ...summary,
    billingThrough: baseline?.through.toISOString(),
    models: models.sort(
      (a, b) => (b.usage.tokens ?? 0) - (a.usage.tokens ?? 0),
    ),
    tasks: tasks.sort((a, b) => b.requests - a.requests),
  };
}
