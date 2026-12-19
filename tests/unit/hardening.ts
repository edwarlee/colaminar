import { strict as assert } from "node:assert";
import test from "node:test";

// An in-memory database with every migration applied. No providers are configured.
process.env.COLAMINAR_TEST = "1";
process.env.COLAMINAR_MODE = "local";

import type { DB } from "@/db";
import { eq } from "drizzle-orm";
import { profiles, participants, rooms, utterances } from "@/db/schema";
import { limit } from "@/lib/rate-limit";
import { Problem } from "@/lib/contracts";
import { createRoom, joinRoom, moderate } from "@/modules/session-engine/rooms";
import { saveUtterance } from "@/modules/session-engine/discussion";
import { gradeChoice } from "@/modules/session-engine/grading";
import { synthesizeMemory } from "@/modules/memory/synthesize";
import { database } from "@/db";

let db: DB;
test.before(async () => {
  db = await database();
});
async function student(name: string) {
  const [row] = await db.insert(profiles).values({ name }).returning();
  return { id: row.id, name, guest: true, university: "", consent: false };
}
async function room(host: Awaited<ReturnType<typeof student>>) {
  const form = new FormData();
  form.set("topic", "Vectors");
  const { code } = await createRoom(db, host, form);
  const [row] = await db.select().from(rooms).where(eq(rooms.code, code));
  return row;
}
const status = (status: number) => (error: unknown) =>
  error instanceof Problem && error.status === status;

test("a unanimous Got it check-in cannot turn a graded mistake into a strength", async () => {
  const host = await student("Host");
  const study = await room(host);
  const submission = { user: host.id, answer: "3", level: 5 };
  const evaluation = gradeChoice(submission, {
    answer: "4",
    explanation: "Add the two values.",
    hint: "Check the sum.",
  });
  const result = await synthesizeMemory(
    study,
    [submission],
    [
      {
        ...submission,
        room: study.id,
        idx: 0,
        check: "Got it",
        takeaway: null,
        created: new Date(),
        evaluation,
      },
    ],
    [],
    [],
  );
  assert.equal(result.concepts_covered[0].check_in_count, 1);
  assert.deepEqual(result.participant_profiles[0].strengths, []);
  assert.equal(result.participant_profiles[0].weaknesses.length, 1);
});

test("stored limits count across calls and reset after the window", async () => {
  for (let i = 0; i < 3; i++) await limit(db, "t:a", [3, 60_000]);
  await assert.rejects(limit(db, "t:a", [3, 60_000]), status(429));
  await assert.rejects(limit(db, "t:b", [3, 60_000], 4), status(429));
  await limit(db, "t:c", [1, 1]);
  await new Promise((r) => setTimeout(r, 20));
  await limit(db, "t:c", [1, 1]);
});

test("only the host can moderate, and removed students cannot rejoin", async () => {
  const host = await student("Host"),
    troll = await student("Troll"),
    late = await student("Late");
  const study = await room(host);
  await joinRoom(db, study.code, troll);
  await assert.rejects(
    moderate(db, study, troll.id, { op: "remove", user: host.id }),
    status(403),
  );
  await assert.rejects(
    moderate(db, study, host.id, { op: "remove", user: host.id }),
  );
  await moderate(db, study, host.id, { op: "remove", user: troll.id });
  const left = await db
    .select()
    .from(participants)
    .where(eq(participants.room, study.id));
  assert.deepEqual(
    left.map((m) => m.user),
    [host.id],
  );
  await assert.rejects(joinRoom(db, study.code, troll), status(403));
  await moderate(db, study, host.id, { op: "lock", locked: true });
  await assert.rejects(joinRoom(db, study.code, late), status(403));
  await moderate(db, study, host.id, { op: "lock", locked: false });
  await joinRoom(db, study.code, late);
});

test("a copy sent long after the original cannot erase it", async () => {
  const host = await student("Speaker"),
    copier = await student("Copier");
  const study = await room(host);
  await joinRoom(db, study.code, copier);
  await db
    .update(rooms)
    .set({ phase: "PEER_EXPLAIN" })
    .where(eq(rooms.id, study.id));
  await db
    .update(participants)
    .set({ stt: true, voice: "live" })
    .where(eq(participants.room, study.id));
  const members = await db
    .select()
    .from(participants)
    .where(eq(participants.room, study.id));
  const speaker = members.find((m) => m.user === host.id)!;
  const copy = members.find((m) => m.user === copier.id)!;
  const words = "the eigenvector flips its direction when lambda is negative";
  await saveUtterance(db, study, speaker, {
    text: words,
    duration: 4_000,
    level: 0.2,
  });
  // Pretend the original arrived ten seconds ago.
  await db
    .update(utterances)
    .set({ ended: new Date(Date.now() - 10_000) })
    .where(eq(utterances.user, host.id));
  await saveUtterance(db, study, copy, {
    text: words,
    duration: 60_000,
    level: 1,
  });
  const lines = await db
    .select()
    .from(utterances)
    .where(eq(utterances.room, study.id));
  assert.equal(lines.length, 1);
  assert.equal(lines[0].user, host.id);
  assert.equal(lines[0].echo, false);
});
