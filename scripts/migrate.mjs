import nextEnv from "@next/env";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { readFile } from "node:fs/promises";
nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
if (!process.env.DATABASE_URL)
  throw Error(
    "Set DATABASE_URL in .env.local or .env for Supabase. Embedded Postgres migrates automatically.",
  );
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
try {
  await sql`select id from auth.users limit 0`;
  await migrate(drizzle(sql), { migrationsFolder: "drizzle" });
  await sql.unsafe(await readFile("scripts/supabase.sql", "utf8"));
  console.log(
    "Colaminar schema, storage and private room notifications installed.",
  );
} finally {
  await sql.end();
}
