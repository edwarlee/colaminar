import { makeProblem, editAgenda } from "./problems";
import {
  requireAnswers,
  readiness,
  withGeneration,
  recap,
} from "./progression";
import { prompts } from "@/lib/ai/prompts";
import { structured } from "@/lib/ai/models";
import { z } from "zod";
import type { StudyCommand } from "@/lib/room-commands";
import { and, eq } from "drizzle-orm";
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
  type StudyRoom,
} from "@/db/schema";
import { phaseLabels, Problem, type Phase } from "@/lib/contracts";
import { hasUsableProblem } from "@/lib/math";
import { roomTiming } from "@/lib/config/limits";
import {
  sameVersion,
  staleRoom,
  postMessage,
  recordEvent,
  currentConcept,
} from "./store";
import { chooseExplainer } from "./facilitator";
import { synthesizeMemory } from "../memory/synthesize";

async function transition(
  db: DB,
  room: StudyRoom,
  phase: Phase,
  extra: Partial<Pick<StudyRoom, "idx" | "spotlight" | "ended" | "plan">> = {},
) {
  const [next] = await db
    .update(rooms)
    .set({
      phase,
      plan: room.plan,
      changed: new Date(),
      nudged: new Date(),
      version: room.version + 1,
      ...extra,
    })
    .where(sameVersion(room))
    .returning();
  if (!next) staleRoom();
  await postMessage(
    db,
    next,
    "system",
    phaseLabels[phase] + " · " + next.plan.concepts[next.idx].name,
  );
  return next;
}

// Keep the normal concept cycle separate from model calls and database writes.
export function nextStep(room: Pick<StudyRoom, "phase" | "idx" | "plan">) {
  const { phase, idx } = room;
  switch (phase) {
    case "LOBBY":
      return { phase: "CONCEPT_INTRO", idx } as const;
    case "CONCEPT_INTRO":
      return { phase: "DIAGNOSTIC_SUBMIT", idx } as const;
    case "DIAGNOSTIC_SUBMIT":
      return { phase: "PEER_EXPLAIN", idx } as const;
    case "PEER_EXPLAIN":
      return { phase: "COMPREHENSION_CHECK", idx } as const;
    case "COMPREHENSION_CHECK":
      if (idx + 1 === room.plan.concepts.length)
        return { phase: "SYNTHESIZING_MEMORY", idx } as const;
      return { phase: "CONCEPT_INTRO", idx: idx + 1 } as const;
    case "SYNTHESIZING_MEMORY":
    case "COMPLETED":
      return staleRoom();
  }
}

export async function advancePhase(db: DB, room: StudyRoom, override = false) {
  const next = nextStep(room);
  if (
    next.phase === "DIAGNOSTIC_SUBMIT" &&
    !hasUsableProblem(room.plan.concepts[next.idx])
  )
    throw new Problem(
      "Regenerate the incomplete problem before opening private answers.",
    );
  if (next.phase === "SYNTHESIZING_MEMORY")
    return finishSession(db, room, true, override);
  if (next.phase === "PEER_EXPLAIN")
    return withGeneration(
      db,
      room,
      "Reviewing everyone’s answers",
      (active) => startDiscussion(db, active),
      (tx) => requireAnswers(tx, room),
    );
  if (next.phase === "CONCEPT_INTRO") {
    let score: number | undefined;
    return withGeneration(
      db,
      room,
      "Preparing the next problem",
      async (active) => {
        const plan = active.plan;
        if (room.phase === "COMPREHENSION_CHECK")
          plan.concepts[room.idx].recap = await recap(db, room);
        const item = plan.concepts[next.idx];
        if (!hasUsableProblem(item))
          plan.concepts[next.idx] = await makeProblem(
            active,
            next.idx,
            item.format ?? "Auto",
            undefined,
            score,
          );
        await db.transaction((tx) =>
          transition(tx, active, next.phase, {
            idx: next.idx,
            plan,
            spotlight: null,
          }),
        );
      },
      async (tx) => {
        if (room.phase === "COMPREHENSION_CHECK")
          score = await readiness(tx, room, override);
      },
    );
  }
  await db.transaction((tx) => transition(tx, room, next.phase));
}

export async function changeAgenda(
  db: DB,
  room: StudyRoom,
  cmd: Extract<StudyCommand, { op: "agenda" | "problem" | "revisit" }>,
) {
  if (cmd.op === "agenda") {
    if (room.phase !== "LOBBY") staleRoom();
    const plan = editAgenda(room.plan, cmd.items, cmd.minutes);
    return db.transaction((tx) => transition(tx, room, "LOBBY", { plan }));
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
                "fast",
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
  let score: number | undefined;
  return withGeneration(
    db,
    room,
    "Writing a new problem",
    async (active) => {
      const plan = active.plan;
      const target = plan.concepts[cmd.index];
      const kind = cmd.kind === "Replace" ? target.practice : cmd.kind;
      const item = await makeProblem(
        active,
        cmd.index,
        cmd.format,
        kind,
        score,
      );
      if (replace) plan.concepts[cmd.index] = item;
      else {
        target.recap = await recap(db, room);
        // Insert only ahead of the current cursor. Past answers retain stable indices.
        plan.concepts.splice(room.idx + 1, 0, item);
      }
      await db.transaction((tx) =>
        transition(tx, active, replace ? room.phase : "CONCEPT_INTRO", {
          plan,
          idx: replace ? room.idx : room.idx + 1,
          spotlight: null,
        }),
      );
    },
    async (tx) => {
      if (!replace) score = await readiness(tx, room, true);
    },
  );
}

async function startDiscussion(db: DB, room: StudyRoom) {
  const entries = await db.select().from(answers).where(currentConcept(room));
  const { evaluations, ...spotlight } = await chooseExplainer(room, entries);
  return db.transaction(async (tx) => {
    const updated = await transition(tx, room, "PEER_EXPLAIN", { spotlight });
    for (const evaluation of evaluations) {
      if (entries.some((a) => a.user === evaluation.user_id))
        await tx
          .update(answers)
          .set({ evaluation })
          .where(
            and(currentConcept(room), eq(answers.user, evaluation.user_id)),
          );
    }
    await recordEvent(tx, updated, "pair", null, spotlight);
  });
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
      .where(eq(messages.room, generating.id))
      .orderBy(messages.created);
    const log = await db
      .select()
      .from(events)
      .where(eq(events.room, generating.id))
      .orderBy(events.id);
    const summary = await synthesizeMemory(
      generating,
      members,
      rows,
      chat,
      log,
    );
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
      await tx.delete(signals).where(eq(signals.room, generating.id));
      await tx
        .update(participants)
        .set({ voice: "off", stt: false })
        .where(eq(participants.room, generating.id));
    });
  } catch (error) {
    // A failed attempt can restore its own phase but cannot undo a later retry.
    await db
      .update(rooms)
      .set({
        phase: previous.phase,
        version: generating.version + 1,
        changed: previous.changed,
      })
      .where(sameVersion(generating));
    throw error;
  }
}
