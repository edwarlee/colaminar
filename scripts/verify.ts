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
  await client.close();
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
  console.log(
    "Passed migration, consent, configuration and simulated Nebius repair checks.",
  );
}
verify().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
