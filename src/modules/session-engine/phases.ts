import { makeProblem, editAgenda } from "./problems";
import { readiness, withGeneration, recap } from "./progression";
import { prompts } from "@/lib/ai/prompts";
import { structured } from "@/lib/ai/models";
import { z } from "zod";
import type { StudyCommand } from "@/lib/room-commands";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { DB } from "@/db";
import {
  rooms,
  participants,
  answers,
  messages,
  memories,
  events,
  links,
  signals,
  summaries,
  insights,
  utterances,
  type StudyRoom,
} from "@/db/schema";
import { Problem } from "@/lib/contracts";
import { hasUsableProblem } from "@/lib/math";
import { roomTiming, speechTiming } from "@/lib/config/limits";
import {
  lockRoom,
  sameVersion,
  staleRoom,
  transition,
  currentConcept,
  membership,
  recordEvent,
} from "./store";
import { keysForPlan } from "./answer-keys";
import { startReview } from "./review";
import { trackCalls } from "./activity";
import { memoryChatLimit, synthesizeMemory } from "../memory/synthesize";
import { prepareNext, preparedNext } from "./preparation";
import { discussionInsights, later, summarizeDiscussion } from "./discussion";

// Keep the normal concept cycle separate from model calls and database writes.
export function nextStep(room: Pick<StudyRoom, "phase" | "idx" | "plan">) {
  const { phase, idx } = room;
  switch (phase) {
    case "LOBBY":
      return { phase: "CONCEPT_INTRO", idx } as const;
    case "CONCEPT_INTRO":
      return { phase: "DIAGNOSTIC_SUBMIT", idx } as const;
    case "DIAGNOSTIC_SUBMIT":
      // Review decides between peer discussion and a solo check-in under lock.
      return { phase: "REVIEW", idx } as const;
    case "PEER_EXPLAIN":
      return { phase: "COMPREHENSION_CHECK", idx } as const;
    case "COMPREHENSION_CHECK":
      if (idx + 1 === room.plan.concepts.length)
        return { phase: "SYNTHESIZING_MEMORY", idx } as const;
      return {
        phase: room.plan.solo ? "DIAGNOSTIC_SUBMIT" : "CONCEPT_INTRO",
        idx: idx + 1,
      } as const;
    case "SYNTHESIZING_MEMORY":
    case "COMPLETED":
      return staleRoom();
  }
}

export async function advancePhase(db: DB, room: StudyRoom, override = false) {
  const next = nextStep(room);
  const openingNextProblem =
    next.phase === "CONCEPT_INTRO" ||
    (next.phase === "DIAGNOSTIC_SUBMIT" &&
      room.phase === "COMPREHENSION_CHECK");
  if (
    next.phase === "DIAGNOSTIC_SUBMIT" &&
    !openingNextProblem &&
    !hasUsableProblem(room.plan.concepts[next.idx])
  )
    throw new Problem(
      "Regenerate the incomplete problem before opening private answers.",
    );
  if (next.phase === "SYNTHESIZING_MEMORY")
    return finishSession(db, room, true, override);
  if (next.phase === "REVIEW") return startReview(db, room);
  if (openingNextProblem) {
    const phase = next.phase;
    const checking = room.phase === "COMPREHENSION_CHECK";
    const item = room.plan.concepts[next.idx];
    async function publish(
      tx: DB,
      active: StudyRoom,
      generated?: Awaited<ReturnType<typeof makeProblem>>,
    ) {
      const plan = structuredClone(active.plan);
      if (checking) plan.concepts[room.idx].recap = await recap(tx, room);
      if (generated) plan.concepts[next.idx] = generated.concept;
      if (room.phase === "LOBBY") plan.startedAt = Date.now();
      return transition(tx, active, phase, {
        answerKeys: keysForPlan(plan, active.answerKeys, generated),
        idx: next.idx,
        plan,
        spotlight: null,
      });
    }

    // A completed, verified question needs no visible generation phase.
    // Lock the same room version and enforce readiness before publishing it.
    if (!override) {
      const ready = await preparedNext(
        db,
        room,
        checking ? 1 : undefined,
        false,
      );
      if (ready || hasUsableProblem(item)) {
        const updated = await db.transaction(async (tx) => {
          const current = await lockRoom(tx, room);
          if (checking) await readiness(tx, current);
          return publish(tx, current, ready);
        });
        later(() => prepareNext(db, updated), "Question preparation");
        return;
      }
    }
    let score: number | undefined;
    let updated: StudyRoom | undefined;
    await withGeneration(
      db,
      room,
      "Preparing the next problem",
      async (active) => {
        const signal = AbortSignal.timeout(30_000);
        const generated = hasUsableProblem(item)
          ? undefined
          : ((await preparedNext(db, room, score)) ??
            (await makeProblem(
              active,
              next.idx,
              item.format ?? "Auto",
              undefined,
              score,
              signal,
            )));
        updated = await db.transaction((tx) => publish(tx, active, generated));
      },
      async (tx) => {
        if (room.phase === "COMPREHENSION_CHECK")
          score = await readiness(tx, room, override);
      },
    );
    if (updated) later(() => prepareNext(db, updated!), "Question preparation");
    return;
  }
  const updated = await db.transaction((tx) =>
    transition(tx, room, next.phase),
  );
  if (updated.phase === "DIAGNOSTIC_SUBMIT")
    later(() => prepareNext(db, updated), "Question preparation");
  return { phase: updated.phase, version: updated.version };
}

export async function changeAgenda(
  db: DB,
  room: StudyRoom,
  cmd: Extract<StudyCommand, { op: "agenda" | "problem" | "revisit" }>,
) {
  if (cmd.op === "agenda") {
    if (room.phase !== "LOBBY") staleRoom();
    const plan = editAgenda(room.plan, cmd.items);
    const edited = await db.transaction((tx) =>
      transition(tx, room, "LOBBY", {
        plan,
        answerKeys: keysForPlan(plan, room.answerKeys),
      }),
    );
    later(() => prepareNext(db, edited), "First question preparation");
    return edited;
  }
  if (cmd.op === "revisit") {
    if (room.phase !== "COMPREHENSION_CHECK") staleRoom();
    return withGeneration(
      db,
      room,
      cmd.method === "AI"
        ? "Finding another explanation"
        : "Opening discussion",
      async (active) => {
        const spotlight = active.spotlight;
        const { cue } =
          cmd.method === "Peer"
            ? {
                cue: "Try a different explanation, then ask a partner to restate it in their own words.",
              }
            : await structured(
                z.object({ cue: z.string().min(1).max(2400) }),
                prompts.revisit,
                {
                  concept: active.plan.concepts[active.idx],
                  misconceptions: spotlight?.misconceptions,
                },
                () => ({
                  cue: "Try drawing the simplest possible case. What changes if you reverse one assumption?",
                }),
                "reasoning",
                { activity: "revisit" },
              );
        await db.transaction(async (tx) => {
          await transition(tx, active, "PEER_EXPLAIN", {
            spotlight: {
              explainer:
                cmd.method === "Peer" ? (spotlight?.explainer ?? null) : null,
              partners: spotlight?.partners ?? [],
              cue,
              misconceptions: spotlight?.misconceptions ?? [],
            },
          });
          await tx
            .update(answers)
            .set({ check: null })
            .where(currentConcept(active));
        });
      },
      async (tx) => {
        await readiness(tx, room, true);
      },
    );
  }
  const replace = cmd.kind === "Replace";
  if (
    !room.plan.concepts[cmd.index] ||
    (room.phase !== "LOBBY" && cmd.index !== room.idx)
  )
    staleRoom();
  if (
    replace
      ? room.phase !== "LOBBY" && room.phase !== "CONCEPT_INTRO"
      : room.phase !== "COMPREHENSION_CHECK"
  )
    staleRoom();
  if (!replace && room.plan.concepts.length >= 24)
    throw new Problem(
      "This session already reached its maximum problem count.",
    );
  let score: number | undefined;
  return withGeneration(
    db,
    room,
    "Writing a new problem",
    async (active) => {
      const plan = active.plan;
      const target = plan.concepts[cmd.index];
      const kind = cmd.kind === "Replace" ? target.practice : cmd.kind;
      const signal = AbortSignal.timeout(30_000);
      const canReuse =
        room.phase === "LOBBY" &&
        cmd.index === room.idx &&
        cmd.format === (target.format ?? "Auto") &&
        !hasUsableProblem(target);
      const generated =
        (canReuse ? await preparedNext(db, room) : undefined) ??
        (await makeProblem(active, cmd.index, cmd.format, kind, score, signal));
      if (replace) plan.concepts[cmd.index] = generated.concept;
      else {
        target.recap = await recap(db, room);
        // Insert only ahead of the current cursor. Past answers retain stable indices.
        plan.concepts.splice(room.idx + 1, 0, generated.concept);
      }
      const updated = await db.transaction((tx) =>
        transition(
          tx,
          active,
          replace
            ? room.phase
            : active.plan.solo
              ? "DIAGNOSTIC_SUBMIT"
              : "CONCEPT_INTRO",
          {
            plan,
            answerKeys: keysForPlan(plan, active.answerKeys, generated),
            idx: replace ? room.idx : room.idx + 1,
            spotlight: null,
          },
        ),
      );
      later(() => prepareNext(db, updated), "Question preparation");
    },
    async (tx) => {
      if (!replace) score = await readiness(tx, room, true);
    },
  );
}

// Commit the busy phase first. Generate outside the transaction, then publish
// the Memory and all personal links together, only if we still own this version.
export async function finishSession(
  db: DB,
  previous: StudyRoom,
  advancing = false,
  override = false,
) {
  if (
    previous.phase === "SYNTHESIZING_MEMORY" &&
    Date.now() - previous.changed.getTime() < roomTiming.memoryRetryMs
  )
    staleRoom();
  const generating = await db.transaction(async (tx) => {
    const next = await transition(tx, previous, "SYNTHESIZING_MEMORY");
    if (advancing) await readiness(tx, previous, override);
    return next;
  });
  try {
    const members = await db
      .select()
      .from(participants)
      .where(eq(participants.room, generating.id));
    const rows = await db
      .select()
      .from(answers)
      .where(eq(answers.room, generating.id));
    const chat = await db
      .select()
      .from(messages)
      .where(
        and(
          eq(messages.room, generating.id),
          inArray(messages.kind, ["human", "ai"]),
        ),
      )
      .orderBy(desc(messages.created))
      .limit(memoryChatLimit);
    chat.reverse();
    const log = await db
      .select()
      .from(events)
      .where(and(eq(events.room, generating.id), eq(events.type, "pair")))
      .orderBy(events.id);
    // Condense the remaining speech so Memory reads notes instead of transcripts.
    await summarizeDiscussion(db, generating.id, true);
    const discussion = await db
      .select()
      .from(summaries)
      .where(eq(summaries.room, generating.id))
      .orderBy(summaries.id);
    const summary = await trackCalls(db, generating, () =>
      synthesizeMemory(generating, members, rows, chat, log, discussion),
    );
    // Finalize any active speaking intervals so the last speaking turn counts in insights.
    const now = new Date();
    for (const member of members) {
      if (!member.speakingSince) continue;
      const elapsed = Math.min(
        Math.max(0, now.getTime() - member.speakingSince.getTime()),
        speechTiming.maxSpeakingMs,
      );
      await db
        .update(participants)
        .set({ spokenMs: member.spokenMs + elapsed, speakingSince: null })
        .where(membership(generating.id, member.user));
    }
    const evaluations = await discussionInsights(db, generating);
    await db.transaction(async (tx) => {
      await transition(tx, generating, "COMPLETED", { ended: new Date() });
      const [saved] = await tx
        .insert(memories)
        .values({ room: generating.id, summary })
        .returning();
      await tx.insert(links).values(
        summary.participant_profiles.map((personal) => ({
          user: personal.user_id,
          memory: saved.id,
          personal,
        })),
      );
      if (evaluations.length) await tx.insert(insights).values(evaluations);
      // The Memory and per-student insights now hold the result. Raw lines and the
      // server-only discussion notes they were built from are deleted with the session.
      await tx.delete(utterances).where(eq(utterances.room, generating.id));
      await tx.delete(summaries).where(eq(summaries.room, generating.id));
      await tx.delete(signals).where(eq(signals.room, generating.id));
      await tx
        .update(participants)
        .set({ voice: "off", stt: false, speakingSince: null })
        .where(eq(participants.room, generating.id));
    });
  } catch (error) {
    // A failed attempt can restore its own phase but cannot undo a later retry.
    const [restored] = await db
      .update(rooms)
      .set({
        phase: previous.phase,
        version: generating.version + 1,
        changed: previous.changed,
      })
      .where(sameVersion(generating))
      .returning();
    if (restored) await recordEvent(db, restored, "generating_failed", null);
    throw error;
  }
}
