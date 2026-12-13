import { randomInt } from "node:crypto";
import { languageFor } from "@/lib/speech";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db";
import { rooms, participants, profiles } from "@/db/schema";
import { modes, formats, Problem, type Profile } from "@/lib/contracts";
import {
  ROOM_CODE,
  ROOM_CODE_LENGTH,
  MAX_PARTICIPANTS,
  MAX_AGENDA_ITEMS,
  DEFAULT_PROBLEMS,
  textLimits,
} from "@/lib/config/limits";
import { assembleMaterial, materialInput } from "@/lib/material";
import { archive } from "../memory/archive";
import { working } from "./progression";
import { buildPlan } from "./facilitator";
import { recordEvent } from "./store";

// The browser sends the text of the pages that match the topic. Uploaded files never reach the server.
function readMaterial(form: FormData) {
  const raw = form.get("material");
  if (!raw) return assembleMaterial([], 0);
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(raw));
  } catch {
    throw new Problem("Check your input. The material couldn't be read.");
  }
  return assembleMaterial(materialInput.parse(parsed), textLimits.material);
}

export async function createRoom(db: DB, me: Profile, form: FormData) {
  const title = z
    .string()
    .trim()
    .min(1)
    .max(textLimits.topic)
    .parse(form.get("topic"));
  let source = z
    .string()
    .max(textLimits.notes)
    .parse(form.get("notes") ?? "");
  const parents = z.array(z.uuid()).max(12).parse(form.getAll("memory"));
  if (me.guest && parents.length)
    throw new Problem("Sign in to continue from a Memory.");
  const previous = parents.length ? await archive(db, me, parents) : [];
  const material = readMaterial(form);
  source += material.text;
  const mode = modes.parse(form.get("mode") ?? "Learn");
  const format = formats.parse(form.get("format") ?? "Auto");
  // The host's browser language picks the speech model. Unsupported languages use English.
  const language = languageFor(String(form.get("language") ?? ""));
  const problemCount = z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_AGENDA_ITEMS)
    .parse(form.get("problemCount") ?? DEFAULT_PROBLEMS);
  const agenda = await buildPlan(
    title,
    source,
    previous.map((x) => x.summary),
    mode,
    problemCount,
  );
  const plan = {
    ...agenda,
    concepts: agenda.concepts.map((item) => ({ ...item, format })),
  };
  // Avoid ambiguous characters in invite codes.
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const nextCode = () =>
    Array.from(
      { length: ROOM_CODE_LENGTH },
      () => alphabet[randomInt(alphabet.length)],
    ).join("");
  let code = nextCode();
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await db.transaction(async (tx) => {
        // Re-read consent inside the transaction so a concurrent opt-out is never missed.
        const [fresh] = await tx
          .select({ consent: profiles.consent, name: profiles.name })
          .from(profiles)
          .where(eq(profiles.id, me.id));
        const consent = fresh ? fresh.consent : me.consent;
        const [room] = await tx
          .insert(rooms)
          .values({
            title,
            source,
            parents,
            materials: material.summary,
            plan,
            host: me.id,
            code,
            language,
            excluded: !consent,
          })
          .returning();
        await tx.insert(participants).values({
          room: room.id,
          user: me.id,
          name: fresh?.name ?? me.name,
          tone: 0,
        });
        await recordEvent(tx, room, "create", me.id);
      });
      return { code };
    } catch (error) {
      const pgCode =
        (error as { code?: string; cause?: { code?: string } })?.code ??
        (error as { cause?: { code?: string } })?.cause?.code;
      if (pgCode === "23505" && attempt < 4) {
        code = nextCode();
        continue;
      }
      throw error;
    }
  }
  return { code };
}

// Lock before counting seats so simultaneous joins cannot exceed capacity.
export async function joinRoom(db: DB, code: string, me: Profile) {
  if (!ROOM_CODE.test(code))
    throw new Problem("Enter a six-character room code.");
  return db.transaction(async (tx) => {
    const [room] = await tx
      .select()
      .from(rooms)
      .where(eq(rooms.code, code))
      .for("update");
    if (!room) throw new Problem("Room not found. Check the invite code.", 404);
    const roster = await tx
      .select()
      .from(participants)
      .where(eq(participants.room, room.id));
    if (roster.some((m) => m.user === me.id)) return {};
    if (working(room) && room.phase === "DIAGNOSTIC_SUBMIT")
      throw new Problem(
        "Answers are being reviewed. Join again when discussion starts.",
      );
    if (room.phase === "COMPLETED" || room.phase === "SYNTHESIZING_MEMORY")
      throw new Problem("This session has ended.");
    if (roster.length >= MAX_PARTICIPANTS)
      throw new Problem("This room already has eight students.");
    const tone = Array.from({ length: MAX_PARTICIPANTS }, (_, i) => i).find(
      (i) => !roster.some((m) => m.tone === i),
    )!;
    const [fresh] = await tx
      .select({ consent: profiles.consent, name: profiles.name })
      .from(profiles)
      .where(eq(profiles.id, me.id));
    await tx.insert(participants).values({
      room: room.id,
      user: me.id,
      name: fresh?.name ?? me.name,
      tone,
    });
    if (!(fresh ? fresh.consent : me.consent))
      await tx
        .update(rooms)
        .set({ excluded: true })
        .where(eq(rooms.id, room.id));
    await recordEvent(tx, room, "join", me.id);
    return {};
  });
}

export async function requireMembership(db: DB, code: string, me: Profile) {
  const [row] = await db
    .select({ room: rooms, participant: participants })
    .from(rooms)
    .innerJoin(
      participants,
      and(eq(participants.room, rooms.id), eq(participants.user, me.id)),
    )
    .where(eq(rooms.code, code));
  if (!row) throw new Problem("Join the room first.", 403);
  return row;
}
