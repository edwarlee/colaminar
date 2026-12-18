import { strict as assert } from "node:assert";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { readFile } from "node:fs/promises";
import {
  aiBaseline,
  profiles,
  rooms,
  participants,
  events,
  utterances,
  summaries,
  memories,
  links,
  insights,
} from "../src/db/schema";
import { trainingRows } from "../src/modules/memory/export-training";
import { eq } from "drizzle-orm";
import { z } from "zod";

async function verify() {
  // An isolated database, no network and no .env values.
  const client = new PGlite();
  const db = drizzle(client);
  await client.exec(`
 create role authenticated;
 create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$select null::uuid$$;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create schema realtime;create table realtime.messages(id serial,extension text);
 create function realtime.topic() returns text language sql as $$select ''::text$$;
 create function realtime.send(jsonb,text,text,boolean) returns void language sql as $$select$$;`);
  await migrate(db, { migrationsFolder: "drizzle" });
  const sql = await readFile("scripts/supabase.sql", "utf8");
  await client.exec(sql);
  await client.exec(sql);
  const ids = [crypto.randomUUID(), crypto.randomUUID()];
  for (const id of ids)
    await client.query("insert into auth.users values ($1)", [id]);
  await db
    .insert(profiles)
    .values(ids.map((id, i) => ({ id, name: "Example " + i, consent: !i })));
  const [r] = await db
    .insert(rooms)
    .values({
      title: "private topic",
      code: "STUDY1",
      host: ids[0],
      source: "",
      parents: [],
      phase: "COMPLETED",
      plan: { subject: "test", subject_tags: [], concepts: [] },
    })
    .returning();
  await db.insert(participants).values(
    ids.map((user, tone) => ({
      room: r.id,
      user,
      tone,
      name: "Example " + tone,
    })),
  );
  await db.insert(events).values({
    room: r.id,
    author: ids[0],
    idx: 0,
    type: "answer",
    phase: "DIAGNOSTIC_SUBMIT",
    payload: { level: 4, answer: "private@example.org" },
  });
  assert.equal((await trainingRows(db).next()).value, undefined);
  await db
    .update(profiles)
    .set({ consent: true })
    .where(eq(profiles.id, ids[1]));
  const record = (await trainingRows(db).next()).value!;
  assert.ok(
    !record.includes("private") &&
      !record.includes(ids[0]) &&
      record.includes("student_1"),
  );
  await db.update(rooms).set({ excluded: true });
  assert.equal((await trainingRows(db).next()).value, undefined);

  process.env.COLAMINAR_MODE = "connected";
  for (const k of [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "DATABASE_URL",
  ])
    delete process.env[k];
  process.env.NEBIUS_API_KEY = "test";
  process.env.NEBIUS_REASONING_MODEL = "reasoning";
  process.env.NEBIUS_FAST_MODEL = "fast";
  const { checkConfig } = await import("../src/lib/config/server");
  assert.throws(checkConfig, /DATABASE_URL/);
  const { structured } = await import("../src/lib/ai/models");
  let calls = 0;
  global.fetch = async (input, init) => {
    assert.match(String(input), /tokenfactory.nebius.com/);
    assert.equal(JSON.parse(String(init?.body)).model, "reasoning");
    return Response.json({
      id: "test",
      created: 1,
      model: "reasoning",
      object: "chat.completion",
      choices: [
        {
          index: 0,
          finish_reason: "stop",
          message: {
            role: "assistant",
            content: ++calls === 1 ? "{}" : '{"answer":42}',
          },
        },
      ],
      usage: { prompt_tokens: 2, completion_tokens: 2, total_tokens: 4 },
    });
  };
  assert.equal(
    (
      await structured(
        z.object({ answer: z.number() }).refine((row) => row.answer === 42),
        "test",
        {},
        () => ({ answer: 0 }),
      )
    ).answer,
    42,
  );
  assert.equal(calls, 2);

  // The provider is enabled. A keyed review must never contact it, even on the last answer.
  const { saveSubmission } =
    await import("../src/modules/session-engine/submissions");
  const { keysForPlan } =
    await import("../src/modules/session-engine/answer-keys");
  const { roomSnapshot } =
    await import("../src/modules/session-engine/snapshot");
  const concept = {
    name: "Arithmetic",
    difficulty: "easy",
    intro: "Consider addition.",
    question: "What is 2 + 2?",
    options: ["3", "4", "5", "6"],
  };
  const key = {
    answer: "4",
    explanation: "private explanation",
    hint: "private hint",
  };
  const plan = { ...r.plan, concepts: [concept], mode: "Exam" as const };
  const [active] = await db
    .update(rooms)
    .set({
      plan,
      answerKeys: keysForPlan(plan, {}, { concept, key }),
      phase: "DIAGNOSTIC_SUBMIT",
    })
    .where(eq(rooms.id, r.id))
    .returning();
  const [host] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.id, ids[0]));
  await saveSubmission(db, active, ids[0], {
    op: "answer",
    answer: "4",
    level: 1,
  });
  const waiting = await roomSnapshot(db, active, host, 0);
  assert.equal(waiting.personal, undefined);
  assert.doesNotMatch(
    JSON.stringify(waiting),
    /answerKeys|private explanation|private hint/,
  );
  await saveSubmission(db, active, ids[1], {
    op: "answer",
    answer: "5",
    level: 5,
  });
  const [reviewed] = await db.select().from(rooms).where(eq(rooms.id, r.id));
  const view = await roomSnapshot(db, reviewed, host, 0);
  assert.equal(view.phase, "PEER_EXPLAIN");
  assert.equal(view.spotlight?.explainer, ids[0]);
  assert.equal(view.personal?.feedback?.verdict, "Correct");
  assert.equal(view.version, active.version + 1);
  assert.equal(calls, 2);

  // On-device speech: crosstalk, condensed notes, private evaluations.
  const {
    saveUtterance,
    summarizeDiscussion,
    discussionInsights,
    forgetSpeaker,
  } = await import("../src/modules/session-engine/discussion");
  const { archive, memoryDetail } =
    await import("../src/modules/memory/archive");
  await db
    .update(participants)
    .set({ stt: true, voice: "live" })
    .where(eq(participants.room, r.id));
  const members = await db
    .select()
    .from(participants)
    .where(eq(participants.room, r.id));
  const [a, b] = ids.map((id) => members.find((m) => m.user === id)!);
  const say = (who: typeof a, text: string, level: number) =>
    saveUtterance(db, reviewed, who, { text, duration: 2500, level });
  await say(a, "The eigenvector keeps its line but flips direction", 0.2);
  // b's microphone heard a, more quietly: dropped.
  await say(b, "the eigenvector keeps its line but flips", 0.05);
  // b talks at the same time about something else: kept.
  await say(b, "Why does a negative eigenvalue flip it?", 0.3);
  await say(b, "Because the factor reverses every component", 0.04);
  // a's microphone caught that line louder: a's copy wins and b's is marked.
  await say(a, "Because the factor reverses every component", 0.35);
  const lines = await db
    .select()
    .from(utterances)
    .where(eq(utterances.room, r.id));
  assert.equal(lines.filter((l) => !l.echo).length, 3);
  assert.equal(lines.filter((l) => l.echo).length, 1);
  assert.equal(lines.filter((l) => l.user === ids[1] && !l.echo).length, 1);
  assert.doesNotMatch(
    JSON.stringify(await roomSnapshot(db, reviewed, host, 0)),
    /eigenvector|eigenvalue/,
  );
  let prompt = "";
  global.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, "fast");
    prompt = JSON.stringify(body.messages);
    return Response.json({
      id: "test",
      created: 1,
      model: "fast",
      object: "chat.completion",
      choices: [
        {
          index: 0,
          finish_reason: "stop",
          message: {
            role: "assistant",
            content: JSON.stringify({
              topics: ["Negative eigenvalues"],
              open_questions: [],
              students: {
                s1: {
                  concept_grasp: "solid",
                  task_understood: "yes",
                  sticking_points: [],
                  explanations: 2,
                  questions: 0,
                  responses: 1,
                },
                s2: {
                  concept_grasp: "partial",
                  task_understood: "yes",
                  sticking_points: ["Why a negative factor flips direction"],
                  explanations: 0,
                  questions: 1,
                  responses: 0,
                },
              },
            }),
          },
        },
      ],
      usage: { prompt_tokens: 2, completion_tokens: 2, total_tokens: 4 },
    });
  };
  // Not due yet: too few words and the concept is still open.
  assert.equal(await summarizeDiscussion(db, r.id), 0);
  assert.equal(await summarizeDiscussion(db, r.id, true), 1);
  assert.equal(await summarizeDiscussion(db, r.id, true), 0);
  assert.match(prompt, /flips direction/);
  assert.ok(!ids.some((id) => prompt.includes(id)) && !/Example/.test(prompt));
  const [stored] = await db
    .select()
    .from(summaries)
    .where(eq(summaries.room, r.id));
  assert.equal(stored.summary.students[ids[0]].concept_grasp, "solid");
  assert.equal(stored.summary.students[ids[1]].concept_grasp, "partial");
  await db
    .update(participants)
    .set({ spokenMs: 60_000, turns: 5 })
    .where(eq(participants.user, ids[0]));
  await db
    .update(participants)
    .set({ spokenMs: 20_000, turns: 3 })
    .where(eq(participants.user, ids[1]));
  const evaluations = await discussionInsights(db, reviewed);
  await db.insert(insights).values(evaluations);
  const mine = evaluations.find((e) => e.user === ids[1])!.insight;
  assert.equal(mine.participation.share, 0.25);
  assert.equal(mine.concepts[0].grasp, "partial");
  // Each student's Memory carries only their own evaluation.
  const profile = {
    strengths: [],
    weaknesses: [],
    recommended_next_topics: [],
  };
  const [memory] = await db
    .insert(memories)
    .values({
      room: r.id,
      summary: {
        schema_version: "v1",
        subject: "test",
        subject_tags: [],
        session_title: "private topic",
        concepts_covered: [],
        qa_pairs: [],
        peer_explanations: [
          {
            concept_id: "c1",
            explainer_user_id: ids[0],
            listener_user_ids: [ids[1]],
            explanation_summary: "Example 1 explained the sign flip.",
            effectiveness: "Clear",
          },
        ],
        participant_profiles: ids.map((user_id) => ({ user_id, ...profile })),
      },
    })
    .returning();
  await db.insert(links).values(
    ids.map((user) => ({
      user,
      memory: memory.id,
      personal: { user_id: user, ...profile },
    })),
  );
  const [student] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.id, ids[1]));
  const [archived] = await archive(db, { ...student, guest: false }, [
    memory.id,
  ]);
  const { trackCalls, trackMaterial, usageFor, siteUsage } =
    await import("../src/modules/session-engine/activity");
  const { recordCall } = await import("../src/lib/ai/activity");
  const { runRoomCommand } =
    await import("../src/modules/session-engine/actions");
  await Promise.all(
    ids.map((id, i) =>
      trackCalls(
        db,
        reviewed,
        async () => {
          await Promise.resolve();
          recordCall("hint", "private-" + i, performance.now(), {
            inputTokens: 0,
            ...(i === 0
              ? {
                  outputTokens: 20,
                  raw: { completion_tokens_details: { reasoning_tokens: 12 } },
                }
              : {}),
          });
        },
        id,
      ),
    ),
  );
  const live = await runRoomCommand(db, student, r.code, "activity", {});
  assert.ok(Array.isArray(live));
  assert.deepEqual(
    live.map((call) => call.model),
    ["private-1", "fast"],
  );
  assert.equal(live[0].output, null);
  assert.equal(live[0].input, 0);
  assert.equal(live[1].input, 2);
  assert.equal(live[1].output, 2);
  await assert.rejects(
    runRoomCommand(
      db,
      { ...student, id: crypto.randomUUID() },
      r.code,
      "activity",
      {},
    ),
    /Join the room/,
  );
  const [detail] = await memoryDetail(db, student, memory.id);
  assert.deepEqual(detail.activity, live);
  assert.equal(archived.activity, undefined);
  const report = await usageFor(db, student.id);
  assert.equal(report.sessions, 1);
  assert.deepEqual(report.total, {
    requests: 2,
    input: 2,
    output: 2,
    tokens: 4,
    thinking: null,
    thinkingReports: 0,
    partial: true,
  });
  assert.deepEqual(
    report.models.map((row) => row.model),
    ["fast", "private-1"],
  );
  assert.equal((await usageFor(db, crypto.randomUUID())).total.requests, 0);
  const site = await siteUsage(db);
  assert.equal(site.total.requests, 3);
  assert.equal(site.sessions, 1);
  assert.equal(site.total.tokens, 24);
  assert.equal(site.total.thinking, 12);
  assert.equal(site.total.thinkingReports, 1);
  assert.equal(
    site.models.find((m) => m.model === "private-0")?.usage.thinking,
    12,
  );
  assert.equal(site.models.length, 3);
  assert.equal(
    site.tasks.reduce((n, t) => n + t.requests, 0),
    3,
  );
  assert.ok(
    !JSON.stringify(site).includes(r.id) &&
      !ids.some((id) => JSON.stringify(site).includes(id)),
  );
  // The billing snapshot already includes all requests through the cutoff.
  const through = new Date(Date.now());
  await db.insert(aiBaseline).values({
    provider: "nebius",
    through,
    models: [
      { model: "fast", input: 100, cached: 15, output: 35 },
      { model: "legacy", input: 8, cached: 2, output: 5 },
    ],
  });
  assert.equal((await siteUsage(db)).total.tokens, 165);
  await assert.rejects(
    trackMaterial(db, async () => {
      const call = recordCall("material", "fast", performance.now(), {
        inputTokens: 21,
        outputTokens: 4,
        raw: { prompt_tokens_details: { cached_tokens: 7 } },
      });
      call.at = through.getTime() + 1;
      recordCall("ocr", "fast", performance.now(), {}, "timeout");
      throw Error("interrupted");
    }),
    /interrupted/,
  );
  const refreshed = await siteUsage(db);
  assert.equal(refreshed.total.tokens, 190);
  assert.equal(refreshed.total.input, 146);
  assert.equal(refreshed.total.output, 44);
  assert.equal(refreshed.models[0].usage.tokens, 175);
  assert.equal(refreshed.models[0].cached, 22);
  assert.equal(refreshed.models[1].model, "legacy");
  assert.equal(refreshed.models[1].usage.requests, 0);
  assert.equal(
    refreshed.models.reduce((sum, row) => sum + (row.usage.tokens ?? 0), 0),
    190,
  );
  assert.equal(refreshed.total.requests, 5);
  assert.equal(refreshed.sessions, 1);
  assert.equal(refreshed.cached, 24);
  assert.equal(refreshed.failed, 1);
  assert.equal((await usageFor(db, student.id)).billingThrough, undefined);
  assert.equal((await usageFor(db, student.id)).total.requests, 2);
  assert.equal(archived.discussion?.concepts[0].grasp, "partial");
  assert.doesNotMatch(JSON.stringify(archived), /solid/);
  // Classmates' permanent user IDs are masked in archived peer_explanations.
  assert.equal(archived.summary.peer_explanations[0].explainer_user_id, "peer");
  assert.deepEqual(archived.summary.peer_explanations[0].listener_user_ids, [
    ids[1],
  ]);
  await forgetSpeaker(db, r.id, ids[1], ["Example 1"]);
  const [scrubbed] = await db
    .select()
    .from(summaries)
    .where(eq(summaries.room, r.id));
  assert.equal(scrubbed.summary.students[ids[1]], undefined);
  assert.ok(scrubbed.summary.students[ids[0]]);
  await client.close();
  console.log(
    "Passed migration, consent, configuration, simulated Nebius repair, provider-free multiple-choice grading and on-device speech checks.",
  );
}
verify().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
