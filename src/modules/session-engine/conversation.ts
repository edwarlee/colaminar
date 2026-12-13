import { and, eq, desc, lt, ne } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db";
import { rooms, messages, type StudyRoom } from "@/db/schema";
import { Problem } from "@/lib/contracts";
import { roomTiming } from "@/lib/config/limits";
import { lastSpoken, spokenContext } from "./discussion";
import { sharedContext } from "./context";
import { reply, structured } from "@/lib/ai/models";
import { prompts } from "@/lib/ai/prompts";
import { sameVersion, postMessage, recordEvent } from "./store";

async function discussionContext(db: DB, room: StudyRoom) {
  const recent = await db
    .select()
    .from(messages)
    .where(and(eq(messages.room, room.id), ne(messages.kind, "voice")))
    .orderBy(desc(messages.created))
    .limit(40);
  // Raw speech only for the last minutes. Earlier discussion arrives as a summary.
  const spoken = await spokenContext(db, room);
  const timeline = [
    ...recent.map((m) => ({ at: m.created, kind: m.kind, text: m.text })),
    ...spoken.recent.map((u) => ({ at: u.ended, kind: "voice", text: u.text })),
  ]
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(-20);
  return {
    ...sharedContext(room, timeline.at(-1)?.text ?? ""),
    spoken_summary: spoken.summary,
    discussion: timeline.map(({ kind, text }, i, rows) => ({
      kind,
      text: text.slice(0, i === rows.length - 1 ? 4000 : 500),
    })),
  };
}
async function streamReply(db: DB, room: StudyRoom) {
  let text = "",
    lastFlush = 0;
  const history = await discussionContext(db, room);
  const [row] = await db
    .insert(messages)
    .values({ room: room.id, kind: "ai", text: "…" })
    .returning();
  try {
    for await (const part of reply(
      history,
      room.plan.concepts[room.idx].name,
    )) {
      text += part;
      if (Date.now() - lastFlush > 450) {
        await db.update(messages).set({ text }).where(eq(messages.id, row.id));
        lastFlush = Date.now();
      }
    }
    if (!text.trim()) throw Error();
    await db.update(messages).set({ text }).where(eq(messages.id, row.id));
    await recordEvent(db, room, "ai", null, { text });
  } catch {
    await db.delete(messages).where(eq(messages.id, row.id));
    throw new Problem("AI response interrupted. Try asking again.", 502);
  }
}

export async function sendChat(
  db: DB,
  room: StudyRoom,
  userId: string,
  text: string,
) {
  if (
    /@ai\b/i.test(text) &&
    room.plan.mode === "Exam" &&
    ["LOBBY", "CONCEPT_INTRO", "DIAGNOSTIC_SUBMIT"].includes(room.phase)
  )
    throw new Problem("AI hints open after everyone submits in Exam mode.");
  await postMessage(db, room, "human", text, userId);
  if (/@ai\b/i.test(text)) await streamReply(db, room);
}

// Every browser sends the heartbeat. Only the first successful update can request a nudge.
export async function maybeNudge(db: DB, room: StudyRoom) {
  if (room.phase !== "PEER_EXPLAIN") return;
  const [lock] = await db
    .update(rooms)
    .set({ nudged: new Date() })
    .where(
      and(
        sameVersion(room),
        lt(rooms.nudged, new Date(Date.now() - roomTiming.nudgeCooldownMs)),
      ),
    )
    .returning();
  if (!lock) return;
  const [last] = await db
    .select()
    .from(messages)
    .where(eq(messages.room, room.id))
    .orderBy(desc(messages.created))
    .limit(1);
  if (last?.kind === "ai") return;
  // Speech counts as activity even though it never appears in chat.
  const activity = Math.max(
    last?.created.getTime() ?? 0,
    (await lastSpoken(db, room.id))?.getTime() ?? 0,
  );
  const silent = Date.now() - activity > roomTiming.nudgeCooldownMs;
  const nudge = await structured(
    z.object({
      shouldIntervene: z.boolean(),
      message: z.string().optional(),
    }),
    prompts.nudge,
    { ...(await discussionContext(db, room)), silent },
    () => ({
      shouldIntervene: silent,
      message:
        "Try explaining just the first step. What would change if you reversed it?",
    }),
    "fast",
  );
  if (
    nudge.shouldIntervene &&
    nudge.message &&
    (await db.$count(rooms, sameVersion(room)))
  )
    await postMessage(db, room, "ai", nudge.message);
}
