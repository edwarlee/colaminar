import { drizzle } from "drizzle-orm/postgres-js";
import { drizzle as embedded } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import postgres from "postgres";
import { cloud } from "@/lib/config/server";
import path from "node:path";
export type DB = PgDatabase<PgQueryResultHKT>;
async function connect(): Promise<DB> {
  if (cloud)
    return drizzle(
      postgres(process.env.DATABASE_URL!, { prepare: false, max: 4 }),
    );
  const { PGlite } = await import("@electric-sql/pglite");
  const client = await PGlite.create(
    process.env.COLAMINAR_TEST === "1"
      ? "memory://"
      : path.join(process.cwd(), ".colaminar"),
  );
  const db = embedded(client);
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return db;
}

// Reuse the connection across development reloads. A failed initialization may be retried.
const shared = globalThis as typeof globalThis & { colaminarDB?: Promise<DB> };
export function database() {
  return (shared.colaminarDB ??= connect().catch((err) => {
    delete shared.colaminarDB;
    throw err;
  }));
}
