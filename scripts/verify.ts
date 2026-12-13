import { strict as assert } from "node:assert";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { readFile } from "node:fs/promises";
import { profiles, rooms, participants, events } from "../src/db/schema";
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
 create schema realtime;create table realtime.messages(id serial);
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
  await client.close();
  console.log(
    "Passed migration, consent, configuration, simulated Nebius repair and provider-free multiple-choice grading checks.",
  );
}
verify().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
