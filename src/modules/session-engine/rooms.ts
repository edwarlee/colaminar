import { collectCalls } from "@/lib/ai/activity";
import type { AiCall } from "@/lib/contracts";
import { saveCalls, saveUnassigned } from "./activity";
import { randomInt } from "node:crypto";
import { languageFor } from "@/lib/speech";
import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db";
import {
  answers,
  rooms,
  participants,
  profiles,
  signals,
  type StudyRoom,
} from "@/db/schema";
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
import { ejectVoice } from "../voice-tokens";
import { later } from "./discussion";
import { prepareNext } from "./preparation";
import { buildPlan } from "./facilitator";
import { makeProblem } from "./problems";
import { keysForPlan } from "./answer-keys";
import { currentConcept, membership, recordEvent, staleRoom } from "./store";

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
  const calls: AiCall[] = [];
  try {
    return await collectCalls(calls, () =>
      createTrackedRoom(db, me, form, calls),
    );
  } catch (error) {
    await saveUnassigned(db, calls);
    throw error;
  }
}

async function createTrackedRoom(
  db: DB,
  me: Profile,
  form: FormData,
  calls: AiCall[],
) {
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
  const solo = form.get("solo") === "1" || form.get("solo") === "true";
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
  const plan: typeof agenda = {
    ...agenda,
    ...(solo ? { solo: true, startedAt: Date.now() } : {}),
    concepts: agenda.concepts.map((item) => ({ ...item, format })),
  };
  // Individual mode skips the lobby and lands directly on the first problem.
  const firstProblem = solo
    ? await makeProblem({ plan, title, source, spotlight: null }, 0, format)
    : undefined;
  if (firstProblem) plan.concepts[0] = firstProblem.concept;
  const answerKeys = firstProblem ? keysForPlan(plan, {}, firstProblem) : {};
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
      const created = await db.transaction(async (tx) => {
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
            answerKeys,
            phase: solo ? "DIAGNOSTIC_SUBMIT" : "LOBBY",
            locked: solo,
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
        await saveCalls(tx, room, calls);
        return room;
      });
      later(
        () => prepareNext(db, created),
        solo ? "Question preparation" : "First question preparation",
      );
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
    if (room.removed.includes(me.id))
      throw new Problem("The host removed you from this room.", 403);
    if (room.locked)
      throw new Problem("The host closed this room to new students.", 403);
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

// Lets the host close the room and remove a student who joined uninvited or stopped
// responding. Otherwise one silent member could hold every step that waits for the group.
export async function moderate(
  db: DB,
  room: StudyRoom,
  hostId: string,
  command: { op: "lock"; locked: boolean } | { op: "remove"; user: string },
) {
  if (room.host !== hostId)
    throw new Problem("Only the host can manage the room.", 403);
  if (command.op === "lock") {
    await db
      .update(rooms)
      .set({ locked: command.locked })
      .where(eq(rooms.id, room.id));
    await recordEvent(db, room, "lock", hostId, { locked: command.locked });
    return;
  }
  const user = command.user;
  if (user === hostId) throw new Problem("The host can't remove themselves.");
  // A running review already read the answers. Wait for it to finish.
  if (working(room)) staleRoom();
  await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(rooms)
      .where(eq(rooms.id, room.id))
      .for("update");
    if (
      !current ||
      working(current) ||
      current.phase === "COMPLETED" ||
      current.phase === "SYNTHESIZING_MEMORY"
    )
      staleRoom();
    const [gone] = await tx
      .delete(participants)
      .where(membership(room.id, user))
      .returning();
    if (!gone) throw new Problem("This student already left.", 404);
    // An answer or check-in for the open problem would still count toward the group.
    await tx
      .delete(answers)
      .where(and(currentConcept(current), eq(answers.user, user)));
    await tx
      .delete(signals)
      .where(
        and(
          eq(signals.room, room.id),
          or(eq(signals.from, user), eq(signals.to, user)),
        ),
      );
    const spotlight = current.spotlight && {
      ...current.spotlight,
      explainer:
        current.spotlight.explainer === user
          ? null
          : current.spotlight.explainer,
      partners: current.spotlight.partners.filter((id) => id !== user),
    };
    await tx
      .update(rooms)
      .set({
        removed: [...new Set([...current.removed, user])],
        spotlight,
      })
      .where(eq(rooms.id, room.id));
    await recordEvent(tx, current, "remove", hostId);
  });
  await ejectVoice(room.id, user);
}
