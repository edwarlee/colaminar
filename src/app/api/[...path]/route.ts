import { z } from "zod";
import { database } from "@/db";
import { Problem } from "@/lib/contracts";
import { config, checkConfig } from "@/lib/config/server";
import { materialLimits, requestLimits } from "@/lib/config/limits";
import { checkLimit, clientIp, limit, rateLimit } from "@/lib/rate-limit";
import type { DB } from "@/db";
import type { Profile } from "@/lib/contracts";
import { identity, localAuth } from "@/modules/identity";
import { archive, memoryDetail } from "@/modules/memory/archive";
import { updateAccount, eraseAccount, exportAccount } from "@/modules/account";
import { createRoom, joinRoom } from "@/modules/session-engine/rooms";
import { siteUsage, trackMaterial, usageFor } from "@/modules/session-engine/activity";
import { runRoomCommand } from "@/modules/session-engine/actions";
import { readPages, selectMaterial } from "@/modules/material";
export const maxDuration = 150;
type Context = { params: Promise<{ path: string[] }> };

const maxJsonBytes = 512 * 1024;
const maxOcrFormBytes =
  materialLimits.ocrPages * materialLimits.ocrImageBytes + 2 * 1024 * 1024;
const maxRoomFormBytes = 3 * 1024 * 1024;

function checkLength(req: Request, limit: number) {
  const raw = req.headers.get("content-length");
  const size = raw ? Number(raw) : NaN;
  if (Number.isFinite(size) && size > limit)
    throw new Problem("Request payload is too large.", 413);
}

function stripNul(value: unknown): unknown {
  if (typeof value === "string") return value.replaceAll("\0", "");
  if (Array.isArray(value)) return value.map(stripNul);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, stripNul(v)]),
    );
  return value;
}

async function readJson(req: Request, limit = maxJsonBytes) {
  checkLength(req, limit);
  let text: string;
  try {
    text = await req.text();
  } catch {
    throw new Problem("Could not read the request body.", 400);
  }
  if (Buffer.byteLength(text, "utf8") > limit)
    throw new Problem("Request payload is too large.", 413);
  try {
    return stripNul(JSON.parse(text));
  } catch {
    throw new Problem("Invalid JSON body.", 400);
  }
}

async function readForm(req: Request, limit: number) {
  checkLength(req, limit);
  try {
    return await req.formData();
  } catch {
    throw new Problem("Invalid form submission.", 400);
  }
}

// Every request that reaches a model counts against the student and their address.
async function aiBudget(db: DB, me: Profile, req: Request, weight = 1) {
  if (!config.ai) return;
  await limit(db, "ai:minute:" + me.id, requestLimits.aiPerMinute, weight);
  await limit(db, "ai:day:" + me.id, requestLimits.aiPerDay, weight);
  await limit(db, "ai:ip:" + clientIp(req), requestLimits.aiPerIpDay, weight);
}

const modelOps = new Set([
  "followup",
  "revise",
  "revisit",
  "agenda",
  "problem",
  "advance",
  "end",
]);
function usesModel(op: string, body: Record<string, unknown>) {
  if (op === "chat")
    return typeof body.text === "string" && /@ai\b/i.test(body.text);
  return modelOps.has(op);
}

async function join(db: DB, me: Profile, req: Request, code: string) {
  const ip = clientIp(req);
  await checkLimit(db, "join:miss:" + ip, requestLimits.joinMissesPerIp);
  await limit(db, "join:" + me.id, requestLimits.joinPerMinute);
  await limit(db, "join:ip:" + ip, requestLimits.joinPerIpMinute);
  try {
    return await joinRoom(db, code, me);
  } catch (error) {
    // Count wrong codes so nobody can walk the code space to find live rooms.
    if (error instanceof Problem && error.status === 404)
      await limit(db, "join:miss:" + ip, requestLimits.joinMissesPerIp).catch(
        () => {},
      );
    throw error;
  }
}

async function handle(req: Request, ctx: Context) {
  checkConfig();
  const segments = (await ctx.params).path;
  const [route, code, op] = segments;
  if (req.headers.get("x-colaminar") !== "1")
    throw new Problem("Use the Colaminar app.", 403);
  if (req.method === "DELETE") {
    if (segments.length !== 1 || route !== "account")
      throw new Problem("Unavailable.", 404);
    const db = await database(),
      me = await identity(db, req);
    if (!me) throw new Problem("Please sign in or join as a guest.", 401);
    // Guests can erase their data too. Anonymous Supabase users are deleted the same way.
    rateLimit("account:erase:" + me.id, 5, 60_000);
    await eraseAccount(db, me);
    return {};
  }
  if (route === "usage" && code === "site" && segments.length === 2) {
    rateLimit("usage:site:" + clientIp(req), 30, 60_000);
    return siteUsage(await database());
  }
  if (route === "config" && segments.length === 1) return config;
  const db = await database(),
    me = await identity(db, req);
  if (route === "me" && segments.length === 1) return { me };
  if (route === "auth" && segments.length === 1) {
    rateLimit("auth:" + clientIp(req), 60, 60_000);
    return localAuth(db, me, await readJson(req, 16 * 1024), req);
  }
  if (!me) throw new Problem("Please sign in or join as a guest.", 401);
  if (route === "usage" && segments.length === 1) return usageFor(db, me.id);
  // Uploads are read in the browser. These steps pick pages and read page images.
  if (route === "material" && code === "select" && segments.length === 2) {
    rateLimit("material:select:" + me.id, 30, 60_000);
    const body = await readJson(req, 1024 * 1024);
    await aiBudget(db, me, req);
    return trackMaterial(db, () => selectMaterial(body));
  }
  if (route === "material" && code === "ocr" && segments.length === 2) {
    rateLimit("material:ocr:" + me.id, 20, 60_000);
    const form = await readForm(req, maxOcrFormBytes);
    const pages = Math.max(1, form.getAll("page").length);
    if (config.ocr) {
      await limit(db, "ocr:day:" + me.id, requestLimits.ocrPagesPerDay, pages);
      await limit(
        db,
        "ocr:ip:" + clientIp(req),
        requestLimits.ocrPagesPerIpDay,
        pages,
      );
    }
    return trackMaterial(db, () => readPages(form));
  }
  if (route === "rooms") {
    if (segments.length === 1) {
      rateLimit("rooms:create:" + me.id, 20, 60_000);
      const form = await readForm(req, maxRoomFormBytes);
      await limit(db, "rooms:day:" + me.id, requestLimits.roomsPerDay);
      await aiBudget(db, me, req);
      return createRoom(db, me, form);
    }
    if (segments.length === 3 && code && op) {
      if (op === "join") return join(db, me, req, code);
      const body = z.record(z.string(), z.unknown()).parse(await readJson(req));
      if (usesModel(op, body)) await aiBudget(db, me, req);
      return runRoomCommand(db, me, code, op, body);
    }
  }
  if (route === "memory" && (segments.length === 1 || segments.length === 2))
    return code ? memoryDetail(db, me, z.uuid().parse(code)) : archive(db, me);
  if (route === "account" && code === "export" && segments.length === 2) {
    await limit(db, "export:" + me.id, requestLimits.exportsPerHour);
    return exportAccount(db, me);
  }
  if (route === "account" && segments.length === 1 && !me.guest) {
    await updateAccount(db, me, await readJson(req, 16 * 1024));
    return {};
  }
  throw new Problem("Unavailable.", 404);
}
export async function POST(req: Request, ctx: Context) {
  try {
    return Response.json(await handle(req, ctx));
  } catch (error) {
    if (error instanceof Problem)
      return Response.json({ error: error.message }, { status: error.status });
    if (error instanceof z.ZodError)
      return Response.json(
        { error: "Check your input. " + error.issues[0]?.message },
        { status: 400 },
      );
    console.error(
      "Colaminar request failed",
      error instanceof Error ? error.name : "unknown",
      (error as { cause?: { code?: string } })?.cause?.code,
    );
    return Response.json(
      {
        error:
          "Could not complete the request. Check the server connection and database setup.",
      },
      { status: 500 },
    );
  }
}
export async function DELETE(req: Request, ctx: Context) {
  return POST(req, ctx);
}
