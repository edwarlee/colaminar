import { trackCalls } from "./activity";
import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { DB } from "@/db";
import { preparedProblems, rooms, type StudyRoom } from "@/db/schema";
import { modelId } from "@/lib/ai/models";
import { config } from "@/lib/config/server";
import { hasUsableProblem } from "@/lib/math";
import { makeProblem, problemInput } from "./problems";
import { sameVersion } from "./store";

// Normal advancement requires full mastery. Never speculate about an override.
function targetIndex(room: StudyRoom) {
  return room.phase === "LOBBY" ? room.idx : room.idx + 1;
}
export function preparationId(room: StudyRoom, score?: number) {
  const lobby = room.phase === "LOBBY";
  const index = targetIndex(room);
  const item = room.plan.concepts[index];
  if (
    !item ||
    hasUsableProblem(item) ||
    (lobby ? score !== undefined : score !== 1)
  )
    return;
  const input = problemInput(
    room,
    index,
    item.format ?? "Auto",
    undefined,
    score,
  );
  return createHash("sha256")
    .update(
      JSON.stringify([
        "v2",
        index,
        lobby ? room.version : null,
        modelId("reasoning", "draft"),
        modelId("reasoning", "verify"),
        input,
      ]),
    )
    .digest("hex");
}

export async function prepareNext(db: DB, room: StudyRoom) {
  if (
    !config.ai ||
    (room.phase !== "LOBBY" &&
      room.phase !== "CONCEPT_INTRO" &&
      room.phase !== "DIAGNOSTIC_SUBMIT")
  )
    return;
  const score = room.phase === "LOBBY" ? undefined : 1;
  const fingerprint = preparationId(room, score);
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
    const index = targetIndex(room);
    const generated = await trackCalls(db, room, () =>
      makeProblem(
        room,
        index,
        room.plan.concepts[index].format ?? "Auto",
        undefined,
        score,
      ),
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

export async function preparedNext(
  db: DB,
  room: StudyRoom,
  score?: number,
  wait = true,
) {
  if (!config.ai) return;
  const fingerprint = preparationId(room, score);
  if (!fingerprint) return;
  // Wait for the worker within the same 30s interactive budget.
  const deadline = Date.now() + 29500;
  let delay = 100;
  while (true) {
    const [draft] = await db
      .select()
      .from(preparedProblems)
      .where(matching(room.id, fingerprint));
    if (!draft || (!wait && !draft.generated)) return;
    if (draft.generated) {
      console.info("Prepared question reused", { index: targetIndex(room) });
      return draft.generated;
    }
    if (Date.now() >= deadline || Date.now() - draft.started.getTime() > 30_000)
      return;
    await new Promise((resolve) => setTimeout(resolve, delay));
    delay = Math.min(delay * 2, 500);
  }
}
