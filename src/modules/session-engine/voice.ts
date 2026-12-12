import { and, eq, lt } from "drizzle-orm";
import type { DB } from "@/db";
import {
  participants,
  signals,
  type StudyRoom,
  type Participant,
} from "@/db/schema";
import { config } from "@/lib/config/server";
import { Problem } from "@/lib/contracts";
import type { VoiceCommand } from "@/lib/room-commands";
import { membership, postMessage } from "./store";
import { speechToken } from "../voice-tokens";

export async function enableTranscription(db: DB, participant: Participant) {
  if (participant.voice === "off")
    throw new Problem("Join voice and confirm transcription first.");
  const grant = await speechToken();
  await db
    .update(participants)
    .set({ stt: true })
    .where(membership(participant.room, participant.user));
  return grant;
}

export async function updateVoice(
  db: DB,
  room: StudyRoom,
  participant: Participant,
  command: VoiceCommand,
) {
  const userId = participant.user;
  const member = membership(room.id, userId);
  switch (command.op) {
    case "voice": {
      const { voice } = command;
      await db
        .update(participants)
        .set({ voice, ...(voice === "off" ? { stt: false } : {}) })
        .where(member);
      if (voice === "off")
        await db
          .delete(signals)
          .where(and(eq(signals.room, room.id), eq(signals.from, userId)));
      break;
    }
    case "signal": {
      // Only the local WebRTC transport exchanges offers and answers through Postgres.
      const { to, data } = command;
      if (
        config.voice ||
        !(await db.$count(participants, membership(room.id, to)))
      )
        throw new Problem("Voice peer unavailable.");
      await db
        .insert(signals)
        .values({ room: room.id, from: userId, to, data });
      await db
        .delete(signals)
        .where(lt(signals.created, new Date(Date.now() - 60_000)));
      break;
    }
    case "stop-stt":
      await db.update(participants).set({ stt: false }).where(member);
      break;
    case "transcripts":
      if (!participant.stt || !["live", "speaking"].includes(participant.voice))
        throw new Problem("Transcription is off.");
      await postMessage(db, room, "voice", command.text, userId);
      break;
  }
}
