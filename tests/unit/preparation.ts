import { strict as assert } from "node:assert";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { participants, preparedProblems, profiles, rooms } from "@/db/schema";

process.env.COLAMINAR_MODE = "auto";
process.env.NEBIUS_API_KEY = "test";
process.env.NEBIUS_REASONING_MODEL = "reasoning";
process.env.NEBIUS_FAST_MODEL = "fast";

test("prepare a private verified question during submission and consume it only after readiness", (t) =>
  exercisePreparation(t, false));

test("solo advancement releases the prepared slot for question three", (t) =>
  exercisePreparation(t, true));

async function exercisePreparation(
  t: import("node:test").TestContext,
  solo: boolean,
) {
  const { advancePhase, changeAgenda } =
    await import("@/modules/session-engine/phases");
  const { prepareNext, preparedNext } =
    await import("@/modules/session-engine/preparation");
  const { keysForPlan, answerKey } =
    await import("@/modules/session-engine/answer-keys");
  const { saveSubmission } =
    await import("@/modules/session-engine/submissions");
  const { roomSnapshot } = await import("@/modules/session-engine/snapshot");
  const client = new PGlite();
  t.after(() => client.close());
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: "drizzle" });
  const [host] = await db.insert(profiles).values({ name: "Host" }).returning();
  const first = {
    name: "Addition",
    difficulty: "easy",
    intro: "Add.",
    question: "2+2?",
    options: ["1", "2", "3", "4"],
  };
  const second = {
    format: "Multiple choice" as const,
    name: "Products",
    difficulty: "easy",
    intro: "",
    question: "",
  };
  const plan = {
    subject: "Arithmetic",
    subject_tags: [],
    solo,
    concepts: solo
      ? [first, second, { ...second, name: "Third" }]
      : [first, second],
  };
  const key = { answer: "4", explanation: "Four.", hint: "Count." };
  const [room] = await db
    .insert(rooms)
    .values({
      host: host.id,
      code: "PREP01",
      title: "Math",
      source: "",
      parents: [],
      phase: "CONCEPT_INTRO",
      plan,
      answerKeys: keysForPlan(plan, {}, { concept: first, key }),
    })
    .returning();
  await db
    .insert(participants)
    .values({ room: room.id, user: host.id, tone: 0, name: host.name });
  const read = async () =>
    (await db.select().from(rooms).where(eq(rooms.id, room.id)))[0];
  const draft = {
    intro: "Multiply.",
    question: "Find the product of 7 and 8.",
    options: ["54", "56", "58", "60"],
    key: {
      correct: "B",
      explanation: "Secret explanation",
      hint: "Use doubling.",
    },
  };
  const responses = [draft, { solution: "7 times 8 is 56.", verdict: "B" }];
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    started.resolve();
    await release.promise;
    const value = responses.shift();
    assert.ok(value);
    return Response.json({
      id: "test",
      created: 1,
      model: "reasoning",
      object: "chat.completion",
      usage: {
        prompt_tokens: 43,
        completion_tokens: 17,
        total_tokens: 60,
        completion_tokens_details: { reasoning_tokens: calls === 1 ? 0 : 12 },
      },
      choices: [
        {
          index: 0,
          finish_reason: "stop",
          message: { role: "assistant", content: JSON.stringify(value) },
        },
      ],
    });
  });
  await advancePhase(db, room);
  await started.promise;
  const open = await read();
  assert.equal(open.phase, "DIAGNOSTIC_SUBMIT");
  assert.equal(open.plan.pending, undefined);
  await prepareNext(db, open);
  assert.equal(calls, 1);
  await saveSubmission(db, open, host.id, {
    op: "answer",
    answer: "4",
    level: 5,
  });
  const checking = await read();
  assert.equal(checking.phase, "COMPREHENSION_CHECK");
  release.resolve();
  const result = await preparedNext(db, checking, 1);
  assert.equal(result?.key?.answer, "56");
  const { activityFor } = await import("@/modules/session-engine/activity");
  const history = await activityFor(db, room.id, host.id);
  assert.deepEqual(
    history.map((call) => call.stage),
    ["verify", "draft"],
  );
  const { summarizeCalls } = await import("@/lib/usage");
  const totals = summarizeCalls(history);
  assert.equal(totals.thinking, 12);
  assert.equal(totals.thinkingReports, 2);
  assert.equal(totals.tokens, 120);
  for (const call of history) {
    assert.equal(call.model, "reasoning");
    assert.equal(call.input, 43);
    assert.equal(call.output, 17);
    assert.ok(call.ms >= 0);
  }
  assert.doesNotMatch(
    JSON.stringify(history),
    /Secret explanation|product|doubling/,
  );
  assert.equal(await preparedNext(db, checking, 0.5), undefined);
  const changed = structuredClone(checking);
  changed.plan.concepts[1].difficulty = "hard";
  assert.equal(await preparedNext(db, changed, 1), undefined);
  const view = await roomSnapshot(db, await read(), host, 0);
  assert.doesNotMatch(
    JSON.stringify(view),
    /Secret explanation|Find the product/,
  );
  await assert.rejects(advancePhase(db, checking), /check in/);
  await saveSubmission(db, checking, host.id, {
    op: "check",
    check: "Got it",
    takeaway: "",
  });
  const third = { ...draft, question: "Which number is 8 times 7?" };
  if (solo) responses.push(third, { solution: "56", verdict: "B" });
  await advancePhase(db, checking);
  const next = await read();
  assert.equal(next.version, checking.version + 1);
  assert.equal(next.plan.concepts[1].question, draft.question);
  assert.equal(answerKey(next)?.answer, "56");
  if (solo) {
    assert.equal(next.phase, "DIAGNOSTIC_SUBMIT");
    await prepareNext(db, next);
    const prepared = await preparedNext(db, next, 1);
    assert.equal(prepared?.concept.question, third.question);
    assert.equal(await preparedNext(db, next, 0.5), undefined);
    assert.equal(calls, 4);

    await saveSubmission(db, next, host.id, {
      op: "answer",
      answer: "56",
      level: 5,
    });
    const reviewed = await read();
    await saveSubmission(db, reviewed, host.id, {
      op: "check",
      check: "Got it",
      takeaway: "",
    });
    const solution = { solution: "56", verdict: "B" };
    responses.push(draft, solution, third, solution);
    await changeAgenda(db, reviewed, {
      op: "problem",
      kind: "Practice",
      format: "Multiple choice",
      index: 1,
    });
    const practice = await read();
    assert.equal(practice.idx, 2);
    assert.equal(practice.phase, "DIAGNOSTIC_SUBMIT");
    await t.waitFor(async () =>
      assert.equal(await db.$count(preparedProblems), 1),
    );
    assert.equal(
      (await preparedNext(db, practice, 1))?.concept.question,
      third.question,
    );
    assert.equal(calls, 8);
    return;
  }
  assert.equal(next.phase, "CONCEPT_INTRO");
  assert.equal(await db.$count(preparedProblems), 0);
  assert.equal(calls, 2);
  await prepareNext(db, open);
  assert.equal(calls, 2);

  const [lobby] = await db
    .insert(rooms)
    .values({
      host: host.id,
      code: "PREP02",
      title: "Math",
      source: "",
      parents: [],
      phase: "LOBBY",
      plan: {
        ...plan,
        concepts: [
          second,
          { ...second, name: "Next" },
          { ...second, name: "Later" },
        ],
      },
    })
    .returning();
  responses.push(draft, { solution: "56", verdict: "B" });
  await prepareNext(db, lobby);
  assert.equal(calls, 4);
  assert.equal((await read()).phase, "CONCEPT_INTRO");
  assert.equal(
    await preparedNext(db, { ...lobby, version: lobby.version + 1 }),
    undefined,
  );
  assert.equal((await preparedNext(db, lobby))?.key?.answer, "56");
  const [hidden] = await db.select().from(rooms).where(eq(rooms.id, lobby.id));
  assert.equal(hidden.plan.concepts[0].question, "");
  assert.deepEqual(hidden.answerKeys, {});
  responses.push(third, { solution: "56", verdict: "B" });
  await advancePhase(db, lobby);
  const [opened] = await db.select().from(rooms).where(eq(rooms.id, lobby.id));
  assert.equal(answerKey(opened)?.answer, "56");
  assert.equal(opened.phase, "CONCEPT_INTRO");
  await t.waitFor(async () =>
    assert.equal(await db.$count(preparedProblems), 1),
  );
  assert.equal(
    (await preparedNext(db, opened, 1))?.concept.question,
    third.question,
  );
  await advancePhase(db, opened);
  const [answering] = await db
    .select()
    .from(rooms)
    .where(eq(rooms.id, lobby.id));
  await prepareNext(db, answering);
  assert.equal(
    (await preparedNext(db, answering, 1))?.concept.question,
    third.question,
  );
  assert.equal(answering.plan.concepts[2].question, "");
  assert.equal(await db.$count(preparedProblems), 1);
  assert.equal(calls, 6);
}
