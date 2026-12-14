import { and, eq, gt, desc, asc, ne, sql } from "drizzle-orm";
import type { DB } from "@/db";
import {
  answers,
  participants,
  messages,
  memories,
  signals,
  type StudyRoom,
} from "@/db/schema";
import type { Profile, RoomView } from "@/lib/contracts";
import { roomTiming } from "@/lib/config/limits";
import { membership, currentConcept } from "./store";
import { answerKey } from "./answer-keys";
import { mastery } from "./facilitator";

// Project each student's view explicitly. Never include raw answers or another student's check-in.
export async function roomSnapshot(
  db: DB,
  room: StudyRoom,
  me: Profile,
  afterSignalId: number,
): Promise<RoomView> {
  await db
    .update(participants)
    .set({ seen: new Date() })
    .where(
      and(
        membership(room.id, me.id),
        sql`${participants.seen} < now() - interval '5 seconds'`,
      ),
    );
  const members = await db
    .select()
    .from(participants)
    .where(eq(participants.room, room.id))
    .orderBy(asc(participants.tone));
  const rows = await db
    .select({
      hasAnswer: sql<boolean>`${answers.answer} is not null`,
      user: answers.user,
      check: answers.check,
    })
    .from(answers)
    .where(currentConcept(room));
  const ownResponse = rows.find((a) => a.user === me.id);
  const [own] =
    ownResponse &&
    (room.phase === "PEER_EXPLAIN" || room.phase === "COMPREHENSION_CHECK")
      ? await db
          .select({
            answer: answers.answer,
            evaluation: answers.evaluation,
            takeaway: answers.takeaway,
          })
          .from(answers)
          .where(and(currentConcept(room), eq(answers.user, me.id)))
      : [];
  const feed = (
    await db
      .select({
        id: messages.id,
        created: messages.created,
        replyTo: messages.replyTo,
        streaming: messages.streaming,
        kind: messages.kind,
        author: messages.author,
        text: messages.text,
      })
      .from(messages)
      .where(and(eq(messages.room, room.id), ne(messages.kind, "voice")))
      .orderBy(desc(messages.created))
      .limit(200)
  ).reverse();
  const [memory] =
    room.phase === "COMPLETED"
      ? await db
          .select({ id: memories.id })
          .from(memories)
          .where(eq(memories.room, room.id))
      : [];
  const incoming = await db
    .select({ id: signals.id, from: signals.from, data: signals.data })
    .from(signals)
    .where(
      and(
        eq(signals.room, room.id),
        eq(signals.to, me.id),
        gt(signals.id, afterSignalId),
        gt(signals.created, new Date(Date.now() - roomTiming.signalWindowMs)),
      ),
    )
    .orderBy(asc(signals.id));
  return {
    id: room.id,
    code: room.code,
    title: room.title,
    phase: room.phase,
    version: room.version,
    host: room.host,
    plan: room.plan,
    pdf: !!room.pdf,
    materials: room.materials,
    index: room.idx,
    language: room.language,
    spotlight: room.spotlight,
    memoryId: memory?.id ?? null,
    members: members.map((m) => ({
      id: m.user,
      name: m.name,
      tone: m.tone,
      online: Date.now() - m.seen.getTime() < roomTiming.onlineWindowMs,
      voice: m.voice,
    })),
    // Spoken lines are stored separately and only reach the AI. Older rooms kept them as messages.
    // Do not leave a crashed stream spinning past the generation timeout.
    messages: feed
      .filter((m) => !m.streaming || Date.now() - m.created.getTime() < 90000)
      .map((m) => ({ ...m, created: m.created.toISOString() })),
    submitted: rows.filter((row) => row.hasAnswer).length,
    answered: !!ownResponse?.hasAnswer,
    personal: own?.answer
      ? {
          answer: own.answer,
          feedback: own.evaluation?.feedback,
          correctAnswer: own.evaluation?.feedback
            ? answerKey(room)?.answer
            : undefined,
          revision: own.evaluation?.revision,
          thread: own.evaluation?.thread,
        }
      : undefined,
    check: ownResponse?.check ?? null,
    takeaway: own?.takeaway ?? "",
    checks: rows.filter((a) => a.check).length,
    mastery: mastery(rows),
    signals: incoming,
    retry: Date.now() - room.changed.getTime() > roomTiming.memoryRetryMs,
    locked: room.locked,
  };
}
