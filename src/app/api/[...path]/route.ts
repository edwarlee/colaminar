import { z } from "zod";
import { database } from "@/db";
import { Problem } from "@/lib/contracts";
import { config, checkConfig } from "@/lib/config/server";
import { identity, localAuth } from "@/modules/identity";
import { archive } from "@/modules/memory/archive";
import { updateAccount, eraseAccount } from "@/modules/account";
import { createRoom, joinRoom } from "@/modules/session-engine/rooms";
import { runRoomCommand } from "@/modules/session-engine/actions";
import { readPages, selectMaterial } from "@/modules/material";
export const maxDuration = 150;
type Context = { params: Promise<{ path: string[] }> };
async function handle(req: Request, ctx: Context) {
  checkConfig();
  const [route, code, op] = (await ctx.params).path;
  if (req.headers.get("x-colaminar") !== "1")
    throw new Problem("Use the Colaminar app.", 403);
  if (route === "config") return config;
  const db = await database(),
    me = await identity(db, req);
  if (route === "me") return { me };
  if (route === "auth") return localAuth(db, me, await req.json());
  if (!me) throw new Problem("Please sign in or join as a guest.", 401);
  // Uploads are read in the browser. These steps pick pages and read page images.
  if (route === "material" && code === "select")
    return selectMaterial(await req.json());
  if (route === "material" && code === "ocr")
    return readPages(await req.formData());
  if (route === "rooms") {
    if (!code) return createRoom(db, me, await req.formData());
    if (op === "join") return joinRoom(db, code, me);
    return runRoomCommand(
      db,
      me,
      code,
      op,
      z.record(z.string(), z.unknown()).parse(await req.json()),
    );
  }
  if (route === "memory")
    return archive(db, me, code ? [z.uuid().parse(code)] : undefined);
  if (route === "account" && !me.guest) {
    if (req.method === "DELETE") {
      await eraseAccount(db, me);
      return {};
    }
    await updateAccount(db, me, await req.json());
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
export const DELETE = POST;
