import { randomInt, randomUUID } from "node:crypto";
import { languageFor } from "@/lib/speech";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db";
import { rooms, participants } from "@/db/schema";
import { modes, formats, Problem, type Profile } from "@/lib/contracts";
import {
  ROOM_CODE,
  ROOM_CODE_LENGTH,
  MAX_PDF_BYTES,
  MAX_PDF_MB,
  MAX_PARTICIPANTS,
  textLimits,
} from "@/lib/config/limits";
import { cloud } from "@/lib/config/server";
import { admin } from "../identity";
import { archive } from "../memory/archive";
import { working } from "./progression";
import { buildPlan } from "./facilitator";
import { recordEvent } from "./store";

async function readMaterial(form: FormData, userId: string) {
  let extractedText = "";
  const file = form.get("pdf");
  let pdf: string | null = null;
  if (form.getAll("pdf").length > 1) throw new Problem("Choose just one PDF.");
  if (file instanceof File && file.size) {
    if (file.size > MAX_PDF_BYTES)
      throw new Problem(`Choose one PDF up to ${MAX_PDF_MB} MB.`);
    try {
      if ((await file.slice(0, 5).text()) !== "%PDF-") throw Error();
      const { extractText } = await import("unpdf");
      const { text } = await extractText(
        new Uint8Array(await file.arrayBuffer()),
        { mergePages: true },
      );
      if (!text.trim()) throw Error();
      extractedText =
        "\n" + text.replaceAll("\0", "").slice(0, textLimits.material);
      pdf = userId + "/" + randomUUID() + ".pdf";
    } catch {
      throw new Problem(
        "Choose an unlocked PDF with selectable text, or paste your notes.",
      );
    }
  }
  return { file, pdf, extractedText };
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
  const { file, pdf, extractedText } = await readMaterial(form, me.id);
  source += extractedText;
  const mode = modes.parse(form.get("mode") ?? "Learn");
  const format = formats.parse(form.get("format") ?? "Auto");
  // The host's browser language picks the speech model. Unsupported languages use English.
  const language = languageFor(String(form.get("language") ?? ""));
  const minutes = z.coerce
    .number()
    .int()
    .min(5)
    .max(240)
    .parse(form.get("minutes") ?? 30);
  const agenda = await buildPlan(
    title,
    source,
    previous.map((x) => x.summary),
    mode,
    minutes,
  );
  const plan = {
    ...agenda,
    concepts: agenda.concepts.map((item) => ({ ...item, format })),
  };
  // Avoid ambiguous characters in invite codes.
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const code = Array.from(
    { length: ROOM_CODE_LENGTH },
    () => alphabet[randomInt(alphabet.length)],
  ).join("");
  if (cloud && pdf && file instanceof File) {
    const { error } = await admin()
      .storage.from("study-pdfs")
      .upload(pdf, file, { contentType: "application/pdf" });
    if (error)
      throw new Problem(
        "PDF storage failed. Check the study-pdfs bucket.",
        502,
      );
  }
  try {
    await db.transaction(async (tx) => {
      const [room] = await tx
        .insert(rooms)
        .values({
          title,
          source,
          parents,
          pdf,
          plan,
          host: me.id,
          code,
          language,
          excluded: !me.consent,
        })
        .returning();
      await tx
        .insert(participants)
        .values({ room: room.id, user: me.id, name: me.name, tone: 0 });
      await recordEvent(tx, room, "create", me.id);
    });
  } catch (error) {
    if (cloud && pdf) await admin().storage.from("study-pdfs").remove([pdf]);
    throw error;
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
    await tx
      .insert(participants)
      .values({ room: room.id, user: me.id, name: me.name, tone });
    if (!me.consent)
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
