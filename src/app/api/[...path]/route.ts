import { z } from "zod";
import { database } from "@/db";
import { Problem } from "@/lib/contracts";
import { config, checkConfig } from "@/lib/config/server";
import { materialLimits } from "@/lib/config/limits";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { identity, localAuth } from "@/modules/identity";
import { archive } from "@/modules/memory/archive";
import { updateAccount, eraseAccount } from "@/modules/account";
import { createRoom, joinRoom } from "@/modules/session-engine/rooms";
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
    if (me.guest) throw new Problem("Unavailable.", 404);
    await eraseAccount(db, me);
    return {};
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
  // Uploads are read in the browser. These steps pick pages and read page images.
  if (route === "material" && code === "select" && segments.length === 2) {
    rateLimit("material:select:" + me.id, 30, 60_000);
    return selectMaterial(await readJson(req, 1024 * 1024));
  }
  if (route === "material" && code === "ocr" && segments.length === 2) {
    rateLimit("material:ocr:" + me.id, 20, 60_000);
    return readPages(await readForm(req, maxOcrFormBytes));
  }
  if (route === "rooms") {
    if (segments.length === 1) {
      rateLimit("rooms:create:" + me.id, 20, 60_000);
      return createRoom(db, me, await readForm(req, maxRoomFormBytes));
    }
    if (segments.length === 3 && code && op) {
      if (op === "join") return joinRoom(db, code, me);
      return runRoomCommand(
        db,
        me,
        code,
        op,
        z.record(z.string(), z.unknown()).parse(await readJson(req)),
      );
    }
  }
  if (route === "memory" && (segments.length === 1 || segments.length === 2))
    return archive(db, me, code ? [z.uuid().parse(code)] : undefined);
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
