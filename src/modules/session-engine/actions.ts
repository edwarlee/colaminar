import { activityFor, trackCalls } from "./activity";
import type { DB } from "@/db";
import type { StudyRoom } from "@/db/schema";
import { Problem, type Profile } from "@/lib/contracts";
import { roomCommand, type StudyCommand } from "@/lib/room-commands";
import { voiceToken } from "../voice-tokens";
import { sendChat, maybeNudge } from "./conversation";
import { privateWork } from "./private-work";
import { working } from "./progression";
import { changeAgenda, advancePhase, finishSession } from "./phases";
import { moderate, requireMembership } from "./rooms";
import { roomSnapshot } from "./snapshot";
import { staleRoom } from "./store";
import { saveSubmission } from "./submissions";
import { changeLanguage, enableTranscription, updateVoice } from "./voice";
import { later, summarizeDiscussion } from "./discussion";

async function applyStudyCommand(
  db: DB,
  room: StudyRoom,
  userId: string,
  command: StudyCommand,
  version: unknown,
) {
  if (working(room) || version !== room.version) staleRoom();
  if (command.op === "answer" || command.op === "check")
    return saveSubmission(db, room, userId, command);

  if (command.op === "followup" || command.op === "revise")
    return privateWork(db, room, userId, command);
  if (command.op === "ready" && room.phase !== "PEER_EXPLAIN") staleRoom();
  const explainerReady =
    command.op === "ready" && room.spotlight?.explainer === userId;
  if (room.host !== userId && !explainerReady)
    throw new Problem("Only the host can move the group on.", 403);
  if (
    command.op === "agenda" ||
    command.op === "problem" ||
    command.op === "revisit"
  )
    return changeAgenda(db, room, command);
  if (command.op !== "end")
    return advancePhase(db, room, command.op === "advance" && command.override);
  if (room.phase === "LOBBY")
    throw new Problem("Start studying before generating a Memory.");
  return finishSession(db, room);
}

// Joining is handled separately. Every operation below requires existing membership.
export async function runRoomCommand(
  db: DB,
  me: Profile,
  code: string,
  operation: string,
  body: Record<string, unknown>,
) {
  const { room, participant } = await requireMembership(db, code, me);
  if (
    operation !== "view" &&
    (room.phase === "COMPLETED" ||
      (room.phase === "SYNTHESIZING_MEMORY" && operation !== "end"))
  )
    staleRoom();

  // Ignore any operation supplied in JSON. The route determines which contract to parse.
  const result = roomCommand.safeParse({ ...body, op: operation });
  if (!result.success) {
    if (result.error.issues[0]?.path[0] === "op")
      throw new Problem("Unknown room action.", 404);
    if (operation === "stt")
      throw new Problem("Join voice and confirm transcription first.");
    throw result.error;
  }
  const command = result.data;
  switch (command.op) {
    case "activity":
      return activityFor(db, room.id, me.id);
    case "view":
      return roomSnapshot(db, room, me, command.after);
    case "ready":
      // This transition does no model work. Return only the committed phase
      // and version so the participant can check in before the next snapshot.
      return applyStudyCommand(db, room, me.id, command, body.version);
    case "agenda":
    case "problem":
    case "revisit":
    case "followup":
    case "revise":
    case "advance":
    case "end":
    case "answer":
    case "check":
      await trackCalls(
        db,
        room,
        () => applyStudyCommand(db, room, me.id, command, body.version),
        command.op === "followup" || command.op === "revise" ? me.id : null,
      );
      // A new concept closes the previous discussion. Summarize it without delaying the room.
      if (
        !room.plan.solo &&
        ((command.op === "advance" && room.phase === "COMPREHENSION_CHECK") ||
          (command.op === "problem" && command.kind !== "Replace"))
      )
        later(() => summarizeDiscussion(db, room.id));
      break;
    case "chat":
      await trackCalls(db, room, () =>
        sendChat(db, room, me.id, command.text, command.replyTo),
      );
      break;
    case "nudge":
      if (room.plan.solo) break;
      await trackCalls(db, room, () => maybeNudge(db, room));
      break;
    case "voice-token":
      if (room.plan.solo)
        throw new Problem("Voice is disabled in individual mode.", 400);
      return voiceToken(room.id, me);
    case "stt":
      if (room.plan.solo)
        throw new Problem("Transcription is disabled in individual mode.", 400);
      return enableTranscription(db, participant);
    case "remove":
    case "lock":
      await moderate(db, room, me.id, command);
      break;
    case "language":
      if (room.plan.solo)
        throw new Problem("Voice is disabled in individual mode.", 400);
      await changeLanguage(db, room, me.id, command.language);
      break;
    case "voice":
    case "signal":
    case "stop-stt":
    case "utterance":
      if (room.plan.solo)
        throw new Problem(
          "Voice and transcription are disabled in individual mode.",
          400,
        );
      await updateVoice(db, room, participant, command);
      break;
    default:
      command satisfies never;
  }
  return {};
}
