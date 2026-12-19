import { demoRequest } from "@/lib/demo";
import { Problem } from "@/lib/contracts";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { demoResponse } from "@/modules/demo";

export const maxDuration = 25;
const maxBytes = 32 * 1024;

// The ordinary room router establishes identity and persists activity. Keep
// this temporary notebook separate, including its per-instance request budget.
export async function POST(req: Request) {
  try {
    if (
      req.headers.get("x-colaminar") !== "1" ||
      req.headers.get("sec-fetch-site") === "cross-site"
    )
      return new Response(null, { status: 403 });
    if (Number(req.headers.get("content-length")) > maxBytes)
      return new Response(null, { status: 413 });
    const raw = await req.text();
    if (Buffer.byteLength(raw) > maxBytes)
      return new Response(null, { status: 413 });
    const parsed = demoRequest.safeParse(JSON.parse(raw));
    if (!parsed.success) return new Response(null, { status: 400 });
    const ip = clientIp(req);
    rateLimit("demo:minute:" + ip, 20, 60_000);
    rateLimit("demo:day:" + ip, 120, 86_400_000);
    rateLimit("demo:total", 150, 60_000);
    const signal = AbortSignal.any([req.signal, AbortSignal.timeout(18_000)]);
    return await demoResponse(parsed.data, signal);
  } catch (error) {
    const status =
      error instanceof Problem
        ? error.status
        : error instanceof SyntaxError
          ? 400
          : 502;
    return new Response(null, { status });
  }
}
