import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  ne,
  or,
  sql,
  TransactionRollbackError,
} from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";
import type { DB } from "@/db";
import {
  participants,
  rooms,
  summaries,
  utterances,
  type Participant,
  type StudyRoom,
  type Utterance,
} from "@/db/schema";
import { roomTiming, speechTiming } from "@/lib/config/limits";
import {
  speakerNote,
  type DiscussionInsight,
  type DiscussionSummary,
  type SpeakerNote,
} from "@/lib/contracts";
import { trackCalls } from "./activity";
import { structured } from "@/lib/ai/models";
import { prompts } from "@/lib/ai/prompts";

// Runs after the response when Next provides a request scope, otherwise immediately.
export function later(
  task: () => Promise<unknown>,
  label = "Discussion summary",
) {
  const run = () =>
    task().catch((error) =>
      console.warn(
        label + " failed",
        error instanceof Error ? error.name : "unknown",
      ),
    );
  try {
    after(run);
  } catch {
    void run();
  }
}

const tokens = (text: string) =>
  new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
export const wordCount = (text: string) => tokens(text).size;

// Share of the shorter line's words that also appear in the other line.
// A far microphone often hears only part of what the near one captured.
export function similarity(a: string, b: string) {
  const x = tokens(a),
    y = tokens(b);
  if (!x.size || !y.size) return 0;
  let shared = 0;
  for (const word of x) if (y.has(word)) shared++;
  return shared / Math.min(x.size, y.size);
}

type Line = Pick<Utterance, "text" | "started" | "ended" | "level">;
export function overlaps(a: Line, b: Line, tolerance = 0) {
  return (
    a.started.getTime() - tolerance < b.ended.getTime() &&
    b.started.getTime() - tolerance < a.ended.getTime()
  );
}

// Two people talking at once produce two separate lines, one from each browser.
// Only near-identical text at the same moment means one microphone picked up the other.
export function isCrosstalk(a: Line, b: Line) {
  if (!overlaps(a, b, speechTiming.echoToleranceMs)) return false;
  const x = tokens(a.text).size,
    y = tokens(b.text).size;
  const shorter = Math.min(x, y),
    longer = Math.max(x, y);
  // A 1-2 word backchannel ("yes", "okay") overlapping a full sentence is not an echo.
  if (shorter < 3 && longer >= shorter * 3) return false;
  return similarity(a.text, b.text) >= speechTiming.echoSimilarity;
}

export async function saveUtterance(
  db: DB,
  room: StudyRoom,
  participant: Participant,
  input: { text: string; duration: number; level: number },
) {
  const ended = new Date();
  const line = {
    text: input.text,
    level: input.level,
    ended,
    started: new Date(ended.getTime() - input.duration),
  };
  const lookbackMs = Math.max(
    speechTiming.echoWindowMs,
    speechTiming.maxUtteranceMs + speechTiming.echoToleranceMs,
  );
  const lineWords = tokens(line.text).size;
  const saved = await db.transaction(async (tx) => {
    // Serialize writes per room and re-check live phase + consent under lock so no raw
    // line can land in a completed room after finishSession deletes utterances.
    const [current] = await tx
      .select({ id: rooms.id, phase: rooms.phase, idx: rooms.idx })
      .from(rooms)
      .where(eq(rooms.id, room.id))
      .for("update");
    if (
      !current ||
      current.phase === "COMPLETED" ||
      current.phase === "SYNTHESIZING_MEMORY" ||
      current.phase === "LOBBY"
    )
      return false;
    const [member] = await tx
      .select({ stt: participants.stt, voice: participants.voice })
      .from(participants)
      .where(
        and(
          eq(participants.room, room.id),
          eq(participants.user, participant.user),
        ),
      );
    if (!member?.stt || !["live", "speaking"].includes(member.voice))
      return false;
    const nearby = await tx
      .select()
      .from(utterances)
      .where(
        and(
          eq(utterances.room, room.id),
          ne(utterances.user, participant.user),
          eq(utterances.echo, false),
          gt(utterances.ended, new Date(ended.getTime() - lookbackMs)),
        ),
      );
    const copies = nearby.filter((other) => isCrosstalk(line, other));
    // Browsers report their own level and timing, so a student could resend a classmate's
    // words as a loud line to take credit for them. Only a near-simultaneous capture can
    // compete. Keep the louder one, since the quieter microphone was further from the speaker.
    const settled = (other: Utterance) =>
      ended.getTime() - other.ended.getTime() > speechTiming.echoReplaceMs;
    if (copies.some((other) => settled(other) || other.level >= line.level))
      return false;
    const toMark = copies.filter((other) => {
      const otherWords = tokens(other.text).size;
      // Never let a short 1-2 word overlap erase a substantially longer explanation.
      return !(lineWords < 3 && otherWords >= Math.max(4, lineWords * 2));
    });
    if (toMark.length)
      await tx
        .update(utterances)
        .set({ echo: true })
        .where(
          inArray(
            utterances.id,
            toMark.map((c) => c.id),
          ),
        );
    await tx.insert(utterances).values({
      ...line,
      room: room.id,
      user: participant.user,
      idx: current.idx,
    });
    return true;
  });
  if (saved) later(() => summarizeDiscussion(db, room.id));
}

// Speaking time comes from the browser's voice activity detector. No audio or text is involved.
export function speakingChange(participant: Participant, voice: string) {
  const now = new Date();
  const since = participant.speakingSince;
  if (voice === "speaking" && !since)
    return {
      speakingSince: now,
      turns: sql`${participants.turns} + 1`,
    };
  if (voice !== "speaking" && since)
    return {
      speakingSince: null,
      spokenMs: sql`${participants.spokenMs} + ${Math.min(
        Math.max(0, now.getTime() - since.getTime()),
        speechTiming.maxSpeakingMs,
      )}`,
    };
  return {};
}

const shortLine = z.string().trim().min(1).max(400);
function fallbackSummary(
  concept: string,
  speakers: string[],
  lines: { student: string; text: string }[],
): DiscussionSummary {
  return {
    topics: [concept],
    open_questions: [],
    students: Object.fromEntries(
      speakers.map((alias) => [
        alias,
        {
          concept_grasp: "not shown",
          task_understood: "unclear",
          sticking_points: [],
          explanations: 0,
          questions: lines.filter(
            (l) => l.student === alias && l.text.includes("?"),
          ).length,
          responses: 0,
        } satisfies SpeakerNote,
      ]),
    ),
  };
}

async function summarizeGroup(
  room: StudyRoom,
  group: Utterance[],
  force: boolean,
  signal?: AbortSignal,
): Promise<DiscussionSummary> {
  const concept = room.plan.concepts[group[0].idx];
  // Labels exist for this call only. Stored notes use user IDs.
  const aliases = new Map(
    [...new Set(group.map((u) => u.user))].map((user, i) => [
      user,
      "s" + (i + 1),
    ]),
  );
  const labels = [...aliases.values()] as [string, ...string[]];
  const lines = group.map((u) => ({
    student: aliases.get(u.user)!,
    text: u.text,
    overlapping: group.some((o) => o.user !== u.user && overlaps(u, o)),
  }));
  const schema = z.object({
    topics: z.array(shortLine).max(8),
    open_questions: z.array(shortLine).max(6),
    students: z.record(z.enum(labels), speakerNote),
  });
  const input = {
    concept: concept?.name,
    task: concept?.question,
    language: room.language,
    students: labels,
    lines,
  };
  const fallback = () =>
    fallbackSummary(concept?.name ?? room.title, labels, lines);
  let generated: DiscussionSummary;
  try {
    generated = await structured(
      schema,
      prompts.discussion,
      input,
      fallback,
      "fast",
      { stage: "discussion", signal },
    );
  } catch (error) {
    // At the end of a session the raw lines are about to be deleted. Keep what can be counted.
    if (!force) throw error;
    generated = fallback();
  }
  const users = new Map([...aliases].map(([user, alias]) => [alias, user]));
  return {
    topics: generated.topics,
    open_questions: generated.open_questions,
    students: Object.fromEntries(
      Object.entries(generated.students).map(([alias, note]) => [
        users.get(alias)!,
        note,
      ]),
    ),
  };
}

// Condenses raw lines into short notes so later model calls only see the essentials.
// A concept is summarized once the room has moved past it, when enough words collect,
// or after summaryEveryMs. force summarizes everything, for the end of a session.
export async function summarizeDiscussion(
  db: DB,
  roomId: string,
  force = false,
) {
  let totalWritten = 0;
  // All remaining voice groups share one finalization budget.
  const signal = force ? AbortSignal.timeout(15000) : undefined;
  const maxPasses = force ? 3 : 1;
  for (let pass = 0; pass < maxPasses; pass++) {
    const pending = await db
      .select()
      .from(utterances)
      .where(
        and(
          eq(utterances.room, roomId),
          eq(utterances.echo, false),
          eq(utterances.summarized, false),
        ),
      )
      .orderBy(asc(utterances.ended));
    if (!pending.length) return totalWritten;
    const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
    if (!room) return totalWritten;
    const groups = new Map<number, Utterance[]>();
    for (const line of pending)
      groups.set(line.idx, [...(groups.get(line.idx) ?? []), line]);
    const due = [...groups.values()].filter((group) => {
      const words = group.reduce((n, u) => n + wordCount(u.text), 0);
      return (
        force ||
        group[0].idx !== room.idx ||
        words >= speechTiming.summaryMaxWords ||
        (words >= speechTiming.summaryMinWords &&
          Date.now() - group[0].ended.getTime() >= speechTiming.summaryEveryMs)
      );
    });
    if (!due.length) return totalWritten;
    const hasClosedConcept = due.some((group) => group[0].idx !== room.idx);
    if (!force && !hasClosedConcept) {
      // One summary run per room at a time. Every browser's lines can trigger it.
      const [lock] = await db
        .update(rooms)
        .set({ summarized: new Date() })
        .where(
          and(
            eq(rooms.id, roomId),
            or(
              isNull(rooms.summarized),
              lt(
                rooms.summarized,
                new Date(Date.now() - speechTiming.summaryCooldownMs),
              ),
            ),
          ),
        )
        .returning({ id: rooms.id });
      if (!lock) return totalWritten;
    }
    let conflicted = false;
    for (const group of due) {
      const summary = await trackCalls(db, room, () =>
        summarizeGroup(room, group, force, signal),
      );
      await db
        .transaction(async (tx) => {
          const claimed = await tx
            .update(utterances)
            .set({ summarized: true })
            .where(
              and(
                inArray(
                  utterances.id,
                  group.map((u) => u.id),
                ),
                eq(utterances.echo, false),
                eq(utterances.summarized, false),
              ),
            )
            .returning({ id: utterances.id });
          // Another run already summarized some lines or a louder mic marked an echo.
          if (claimed.length !== group.length) {
            conflicted = true;
            tx.rollback();
            return;
          }
          await tx
            .insert(summaries)
            .values({ room: roomId, idx: group[0].idx, summary });
          totalWritten++;
        })
        .catch((error) => {
          if (!(error instanceof TransactionRollbackError)) throw error;
        });
    }
    if (!conflicted) break;
  }
  return totalWritten;
}

// Recent raw speech plus the latest notes for the current concept, for chat replies and nudges.
export async function spokenContext(db: DB, room: StudyRoom) {
  const recent = await db
    .select({ text: utterances.text, ended: utterances.ended })
    .from(utterances)
    .where(
      and(
        eq(utterances.room, room.id),
        eq(utterances.echo, false),
        gt(utterances.ended, new Date(Date.now() - roomTiming.voiceContextMs)),
      ),
    )
    .orderBy(asc(utterances.ended))
    .limit(20);
  const [latest] = await db
    .select({ summary: summaries.summary })
    .from(summaries)
    .where(and(eq(summaries.room, room.id), eq(summaries.idx, room.idx)))
    .orderBy(desc(summaries.id))
    .limit(1);
  return {
    recent,
    // Topics only. Per-student notes never reach shared output.
    summary: latest && {
      topics: latest.summary.topics,
      open_questions: latest.summary.open_questions,
    },
  };
}

// The latest moment anyone was heard, from transcripts or voice activity.
export async function lastSpoken(db: DB, roomId: string) {
  const [line] = await db
    .select({ ended: utterances.ended })
    .from(utterances)
    .where(eq(utterances.room, roomId))
    .orderBy(desc(utterances.ended))
    .limit(1);
  const now = Date.now();
  const talking = await db.$count(
    participants,
    and(
      eq(participants.room, roomId),
      eq(participants.voice, "speaking"),
      gt(participants.seen, new Date(now - roomTiming.onlineWindowMs)),
      gt(
        participants.speakingSince,
        new Date(now - speechTiming.maxSpeakingMs),
      ),
    ),
  );
  return talking ? new Date() : line?.ended;
}

type Note = { idx: number; note: SpeakerNote };
export function combineInsight(
  conceptNames: string[],
  notes: Note[],
  activity: { spokenMs: number; turns: number },
  totalSpokenMs: number,
): DiscussionInsight {
  const concepts = new Map<number, DiscussionInsight["concepts"][number]>();
  const counts = { explanations: 0, questions: 0, responses: 0 };
  for (const { idx, note } of notes) {
    const current = concepts.get(idx) ?? {
      name: conceptNames[idx] ?? "Discussion",
      grasp: "not shown",
      task: "unclear",
      sticking_points: [],
    };
    // Later evidence about the same concept replaces earlier evidence.
    if (note.concept_grasp !== "not shown") current.grasp = note.concept_grasp;
    if (note.task_understood !== "unclear") current.task = note.task_understood;
    current.sticking_points = [
      ...new Set([...current.sticking_points, ...note.sticking_points]),
    ].slice(0, 6);
    concepts.set(idx, current);
    counts.explanations += note.explanations;
    counts.questions += note.questions;
    counts.responses += note.responses;
  }
  return {
    concepts: [...concepts]
      .sort((a, b) => a[0] - b[0])
      .map(([, concept]) => concept),
    participation: {
      spoken_seconds: Math.round(activity.spokenMs / 1000),
      share:
        totalSpokenMs > 0
          ? Math.round((activity.spokenMs / totalSpokenMs) * 100) / 100
          : null,
      turns: activity.turns,
      ...counts,
      transcribed: notes.length > 0,
    },
  };
}

// One private evaluation per member, built from stored notes and counters without a model call.
export async function discussionInsights(db: DB, room: StudyRoom) {
  const members = await db
    .select()
    .from(participants)
    .where(eq(participants.room, room.id));
  const stored = await db
    .select()
    .from(summaries)
    .where(eq(summaries.room, room.id))
    .orderBy(asc(summaries.id));
  const total = members.reduce((n, m) => n + m.spokenMs, 0);
  const names = room.plan.concepts.map((c) => c.name);
  return members.map((member) => ({
    room: room.id,
    user: member.user,
    insight: combineInsight(
      names,
      stored.flatMap(({ idx, summary }) => {
        const note = summary.students[member.user];
        return note ? [{ idx, note }] : [];
      }),
      member,
      total,
    ),
  }));
}

export async function forgetSpeaker(
  tx: DB,
  roomId: string,
  userId: string,
  names: string[] = [],
) {
  const rows = await tx
    .select()
    .from(summaries)
    .where(eq(summaries.room, roomId));
  const escape = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const scrub = (text: string) => {
    let out = text.replaceAll(userId, "deleted");
    for (const raw of new Set(names.map((n) => n.trim()).filter(Boolean))) {
      const pattern = `(?<![\\p{L}\\p{N}_])${escape(raw)}(?![\\p{L}\\p{N}_])`;
      out = out.replace(
        new RegExp(pattern, raw.length >= 2 ? "giu" : "gu"),
        "[removed]",
      );
    }
    return out;
  };
  for (const row of rows) {
    const hadUser = !!row.summary.students[userId];
    const { [userId]: _, ...students } = row.summary.students;
    const topics = row.summary.topics.map(scrub);
    const open_questions = row.summary.open_questions.map(scrub);
    const proseChanged =
      topics.some((t, i) => t !== row.summary.topics[i]) ||
      open_questions.some((q, i) => q !== row.summary.open_questions[i]);
    if (hadUser || proseChanged)
      await tx
        .update(summaries)
        .set({ summary: { ...row.summary, topics, open_questions, students } })
        .where(eq(summaries.id, row.id));
  }
}
