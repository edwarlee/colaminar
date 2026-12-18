import { timingSafeEqual } from "node:crypto";
import { database } from "@/db";
import { runRetention } from "@/modules/retention";
export const maxDuration = 300;

// Vercel Cron calls this daily with "Authorization: Bearer $CRON_SECRET".
function authorized(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const expected = Buffer.from("Bearer " + secret);
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(req: Request) {
  if (!authorized(req))
    return Response.json({ error: "Unavailable." }, { status: 404 });
  try {
    const report = await runRetention(await database());
    console.info("Colaminar retention", JSON.stringify(report));
    return Response.json(report);
  } catch (error) {
    console.error(
      "Colaminar retention failed",
      error instanceof Error ? error.name : "unknown",
    );
    return Response.json({ error: "Retention failed." }, { status: 500 });
  }
}
