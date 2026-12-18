import { createHmac } from "node:crypto";
import { sql } from "drizzle-orm";
import type { DB } from "@/db";
import { rateLimits } from "@/db/schema";
import { Problem } from "./contracts";

type Bucket = { count: number; reset: number };
const buckets = new Map<string, Bucket>();
const maxBuckets = 10_000;
let lastSweep = 0;

function sweep(now: number) {
  if (now - lastSweep < 60_000 && buckets.size < maxBuckets) return;
  lastSweep = now;
  for (const [key, bucket] of buckets)
    if (bucket.reset <= now) buckets.delete(key);
  if (buckets.size >= maxBuckets) buckets.clear();
}

function rawIp(req: Request) {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "local";
}

// Rate-limit keys are stored in the database, so they carry a keyed hash instead of the address.
// Every instance must share the secret for counters to match.
function ipSecret() {
  const env = process.env;
  return (
    env.IP_HASH_SECRET?.trim() ||
    env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "colaminar-local"
  );
}

export function hashIp(ip: string) {
  return createHmac("sha256", ipSecret())
    .update(ip)
    .digest("base64url")
    .slice(0, 22);
}

export function clientIp(req: Request) {
  return hashIp(rawIp(req));
}

const tooMany = () =>
  new Problem("Too many requests. Please wait a moment and try again.", 429);

// Per-instance only. Prefer limit() for anything that costs money or guards access.
export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  sweep(now);
  const current = buckets.get(key);
  if (!current || current.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return;
  }
  if (current.count >= limit) throw tooMany();
  current.count++;
}

// Counts one request in a window shared by every server instance.
export async function limit(
  db: DB,
  key: string,
  [max, windowMs]: readonly [number, number],
  weight = 1,
) {
  const reset = new Date(Date.now() + windowMs);
  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: weight, reset })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.reset} <= now() then ${weight} else ${rateLimits.count} + ${weight} end`,
        reset: sql`case when ${rateLimits.reset} <= now() then excluded.reset_at else ${rateLimits.reset} end`,
      },
    })
    .returning({ count: rateLimits.count });
  if (Math.random() < 0.01)
    await db.delete(rateLimits).where(sql`${rateLimits.reset} < now()`);
  if (row.count > max) throw tooMany();
}

// Throws if a window is already full, without counting this request.
export async function checkLimit(
  db: DB,
  key: string,
  [max]: readonly [number, number],
) {
  const [row] = await db
    .select({ count: rateLimits.count })
    .from(rateLimits)
    .where(sql`${rateLimits.key} = ${key} and ${rateLimits.reset} > now()`);
  if (row && row.count >= max) throw tooMany();
}
