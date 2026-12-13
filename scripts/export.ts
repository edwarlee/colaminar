import { loadEnvConfig } from "@next/env";
async function main() {
  loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
  if (!process.env.DATABASE_URL || process.env.COLAMINAR_MODE === "local")
    throw Error(
      "Set DATABASE_URL and use connected mode for the operator export.",
    );
  const { default: postgres } = await import("postgres");
  const { drizzle } = await import("drizzle-orm/postgres-js");
  const { trainingRows } =
    await import("../src/modules/memory/export-training");
  const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 1 });
  try {
    for await (const line of trainingRows(drizzle(sql))) console.log(line);
  } finally {
    await sql.end();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
