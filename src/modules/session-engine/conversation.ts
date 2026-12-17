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

const activeStreams = new Set<string>();

async function isRoomActive(db: DB, roomId: string) {
  const [current] = await db
    .select({ phase: rooms.phase })
    .from(rooms)
    .where(eq(rooms.id, roomId));
  return (
    !!current &&
    current.phase !== "COMPLETED" &&
    current.phase !== "SYNTHESIZING_MEMORY"
  );
}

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
async function streamReply(db: DB, room: StudyRoom, quoted?: string) {
  if (activeStreams.has(room.id))
    throw new Problem(
      "Wait for the current AI response to finish before asking again.",
      429,
    );
  activeStreams.add(room.id);
  let text = "",
    lastFlush = 0;
  let rowId: string | null = null;
  try {
    const history = await discussionContext(db, room);
    const [row] = await db
      .insert(messages)
      .values({ room: room.id, kind: "ai", text: "…", streaming: true })
      .returning();
    rowId = row.id;
    for await (const part of reply(
      { ...history, replying_to: quoted },
      room.plan.concepts[room.idx]?.name ?? room.title,
    )) {
      text += part;
      if (Date.now() - lastFlush > 450) {
        if (!(await isRoomActive(db, room.id))) {
          await db.delete(messages).where(eq(messages.id, row.id));
          return;
        }
        await db.update(messages).set({ text }).where(eq(messages.id, row.id));
        lastFlush = Date.now();
      }
    }
    if (!text.trim()) throw Error();
    if (!(await isRoomActive(db, room.id))) {
      await db.delete(messages).where(eq(messages.id, row.id));
      return;
    }
    await db
      .update(messages)
      .set({ text, streaming: false })
      .where(eq(messages.id, row.id));
    await recordEvent(db, room, "ai", null, { text });
  } catch {
    if (rowId) {
      await db.delete(messages).where(eq(messages.id, rowId));
      await recordEvent(db, room, "refresh", null);
    }
    throw new Problem("AI response interrupted. Try asking again.", 502);
  } finally {
    activeStreams.delete(room.id);
  }
}

export async function sendChat(
  db: DB,
  room: StudyRoom,
  userId: string,
  text: string,
  replyTo?: string,
) {
  if (
    /@ai\b/i.test(text) &&
    room.plan.mode === "Exam" &&
    ["LOBBY", "CONCEPT_INTRO", "DIAGNOSTIC_SUBMIT"].includes(room.phase)
  )
    throw new Problem("AI hints open after everyone submits in Exam mode.");
  let quoted: string | undefined;
  if (replyTo) {
    const [target] = await db
      .select({ text: messages.text, kind: messages.kind })
      .from(messages)
      .where(
        and(
          eq(messages.id, replyTo),
          eq(messages.room, room.id),
          eq(messages.streaming, false),
        ),
      );
    if (!target || !["human", "ai"].includes(target.kind))
      throw new Problem(
        "That message is unavailable. Remove the reply and try again.",
      );
    quoted = target.text;
  }
  await postMessage(db, room, "human", text, userId, replyTo);
  if (/@ai\b/i.test(text)) await streamReply(db, room, quoted);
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
      message: z.string().trim().min(1).max(1200).nullish(),
    }),
    prompts.nudge,
    { ...(await discussionContext(db, room)), silent },
    () => ({
      shouldIntervene: silent,
      message: silent
        ? "Try explaining just the first step. What would change if you reversed it?"
        : null,
    }),
    "fast",
    {activity: "nudge"},
  );
  if (!nudge.shouldIntervene || !nudge.message) return;
  await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(rooms)
      .where(sameVersion(room))
      .for("update");
    if (!current || current.phase !== "PEER_EXPLAIN") return;
    await postMessage(tx, current, "ai", nudge.message!);
  });
}
