import { loadEnvConfig } from "@next/env";

// One-off: new rooms keep only extracted text, so legacy uploads can go.
// Lists every file in the study-pdfs bucket, removes it and clears the room references.
// Pass --dry-run to only count the files.
async function main() {
  loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY,
    database = process.env.DATABASE_URL;
  if (!url || !key || !database)
    throw Error("Set the Supabase URL, service key and DATABASE_URL.");
  const dry = process.argv.includes("--dry-run");
  const { createClient } = await import("@supabase/supabase-js");
  const storage = createClient(url, key, {
    auth: { persistSession: false },
  }).storage.from("study-pdfs");
  const files: string[] = [];
  async function walk(prefix: string) {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await storage.list(prefix, {
        limit: 1000,
        offset,
      });
      if (error) throw Error("Could not list study-pdfs: " + error.message);
      for (const item of data) {
        const path = prefix ? `${prefix}/${item.name}` : item.name;
        // Folders have no id in Supabase listings.
        if (item.id) files.push(path);
        else await walk(path);
      }
      if (data.length < 1000) break;
    }
  }
  await walk("");
  console.log(`${files.length} legacy file(s) in study-pdfs.`);
  if (dry || !files.length) return;
  for (let i = 0; i < files.length; i += 100) {
    const { error } = await storage.remove(files.slice(i, i + 100));
    if (error) throw Error("Could not remove files: " + error.message);
  }
  const { default: postgres } = await import("postgres");
  const sql = postgres(database, { prepare: false, max: 1 });
  try {
    await sql`update rooms set source_pdf_path = null where source_pdf_path is not null`;
  } finally {
    await sql.end();
  }
  console.log("Removed. Rooms no longer reference uploaded PDFs.");
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
