import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { DB } from "@/db";
import { preparedProblems, rooms, type StudyRoom } from "@/db/schema";
import { config } from "@/lib/config/server";
import { hasUsableProblem } from "@/lib/math";
import { makeProblem, problemInput } from "./problems";
import { sameVersion } from "./store";

// Normal advancement requires full mastery. Never speculate about an override.
export function preparationId(room: StudyRoom, score: number) {
  const index = room.idx + 1;
  const item = room.plan.concepts[index];
  if (!item || hasUsableProblem(item) || score !== 1) return;
  const input = problemInput(
    room,
    index,
    item.format ?? "Auto",
    undefined,
    score,
  );
  return createHash("sha256")
    .update(JSON.stringify([index, process.env.NEBIUS_REASONING_MODEL, input]))
    .digest("hex");
}

export async function prepareNext(db: DB, room: StudyRoom) {
  if (!config.ai || room.phase !== "DIAGNOSTIC_SUBMIT") return;
  const fingerprint = preparationId(room, 1);
  if (!fingerprint) return;
  // Serialize only the claim with phase transitions. A late callback cannot
  // recreate a draft deleted by a subsequent advance or early finish.
  const claimed = await db.transaction(async (tx) => {
    const [current] = await tx
      .select({ id: rooms.id })
      .from(rooms)
      .where(sameVersion(room))
      .for("update");
    if (!current) return false;
    const rows = await tx
      .insert(preparedProblems)
      .values({ room: room.id, fingerprint })
      .onConflictDoNothing()
      .returning();
    return rows.length === 1;
  });
  if (!claimed) return;
  const match = matching(room.id, fingerprint);
  try {
    const index = room.idx + 1;
    const generated = await makeProblem(
      room,
      index,
      room.plan.concepts[index].format ?? "Auto",
      undefined,
      1,
    );
    // Update only the original claim. An intervening transition may have removed it.
    await db.update(preparedProblems).set({ generated }).where(match);
  } catch (error) {
    await db.delete(preparedProblems).where(match);
    throw error;
  }
}

function matching(id: string, fingerprint: string) {
  return and(
    eq(preparedProblems.room, id),
    eq(preparedProblems.fingerprint, fingerprint),
  );
}

export async function preparedNext(db: DB, room: StudyRoom, score: number) {
  if (!config.ai) return;
  const fingerprint = preparationId(room, score);
  if (!fingerprint) return;
  // Give an in-flight solve a short head start without risking the room's
  // 120s generation lease if the original worker was interrupted.
  const deadline = Date.now() + 4000;
  while (true) {
    const [draft] = await db
      .select()
      .from(preparedProblems)
      .where(matching(room.id, fingerprint));
    if (!draft) return;
    if (draft.generated) return draft.generated;
    if (
      Date.now() >= deadline ||
      Date.now() - draft.started.getTime() > 110_000
    )
      return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}
