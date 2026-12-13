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

export function clientIp(req: Request) {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "local";
}

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  sweep(now);
  const current = buckets.get(key);
  if (!current || current.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return;
  }
  if (current.count >= limit)
    throw new Problem(
      "Too many requests. Please wait a moment and try again.",
      429,
    );
  current.count++;
}
