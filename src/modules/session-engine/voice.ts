import { and, eq, lt } from "drizzle-orm";
import type { DB } from "@/db";
import {
  participants,
  rooms,
  signals,
  type StudyRoom,
  type Participant,
} from "@/db/schema";
import { config } from "@/lib/config/server";
import { Problem } from "@/lib/contracts";
import type { SpeechLanguage } from "@/lib/speech";
import type { VoiceCommand } from "@/lib/room-commands";
import { membership, recordEvent, staleRoom } from "./store";
import { saveUtterance, speakingChange } from "./discussion";

// Consent only. The browser downloads its model and transcribes locally.
export async function enableTranscription(db: DB, participant: Participant) {
  if (participant.voice === "off")
    throw new Problem("Join voice and confirm transcription first.");
  await db
    .update(participants)
    // Keep when the student agreed, so consent can be shown later (Art. 7(1) GDPR).
    .set({ stt: true, sttAt: new Date() })
    .where(membership(participant.room, participant.user));
  return {};
}

// The host may switch at any time. Transcribing browsers load the matching model.
export async function changeLanguage(
  db: DB,
  room: StudyRoom,
  userId: string,
  language: SpeechLanguage,
) {
  if (room.host !== userId)
    throw new Problem("Only the host can change the speech language.", 403);
  if (room.language === language) return;
  await db.update(rooms).set({ language }).where(eq(rooms.id, room.id));
  await recordEvent(db, room, "language", userId, { language });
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
      // Lock the participant row so concurrent updates cannot double-count speaking time or
      // overwrite finishSession's cleanup after COMPLETED.
      await db.transaction(async (tx) => {
        const [currentRoom] = await tx
          .select({ phase: rooms.phase })
          .from(rooms)
          .where(eq(rooms.id, room.id));
        if (
          !currentRoom ||
          currentRoom.phase === "COMPLETED" ||
          currentRoom.phase === "SYNTHESIZING_MEMORY"
        )
          staleRoom();
        const [current] = await tx
          .select()
          .from(participants)
          .where(member)
          .for("update");
        if (!current) staleRoom();
        await tx
          .update(participants)
          .set({
            voice,
            ...(voice === "off" ? { stt: false } : {}),
            ...speakingChange(current, voice),
          })
          .where(member);
        if (voice === "off")
          await tx
            .delete(signals)
            .where(and(eq(signals.room, room.id), eq(signals.from, userId)));
      });
      break;
    }
    case "signal": {
      // Only the local WebRTC transport exchanges offers and answers through Postgres.
      const { to, data } = command;
      if (
        config.voice ||
        to === userId ||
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
    case "utterance":
      if (!participant.stt || !["live", "speaking"].includes(participant.voice))
        throw new Problem("Transcription is off.");
      if (room.phase === "LOBBY") return;
      await saveUtterance(db, room, participant, command);
      break;
  }
}
