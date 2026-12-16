import { z } from "zod";
import { choices, agendaItem, formats } from "./contracts";
import { MAX_AGENDA_ITEMS, speechTiming, textLimits } from "./config/limits";
import { speechLanguage } from "./speech";

// The operation comes from the URL. Callers supply only the fields for that operation.
// The room hook adds the observed version to study actions before sending them.
const messageText = z.string().trim().min(1).max(textLimits.message);
export const roomCommand = z.discriminatedUnion("op", [
  z.object({ op: z.literal("activity") }),
  z.object({
    op: z.literal("view"),
    after: z.number().int().nonnegative().default(0),
  }),
  z.object({ op: z.literal("advance"), override: z.boolean().optional() }),
  z.object({
    op: z.literal("agenda"),
    items: z.array(agendaItem).min(1).max(MAX_AGENDA_ITEMS),
  }),
  z.object({
    op: z.literal("problem"),
    kind: z.enum(["Replace", "Practice", "Verification", "Simpler"]),
    format: formats,
    index: z.number().int().nonnegative(),
  }),
  z.object({ op: z.literal("revisit"), method: z.enum(["Peer", "AI"]) }),
  z.object({ op: z.literal("followup"), question: messageText }),
  z.object({
    op: z.literal("revise"),
    answer: z.string().trim().min(1).max(textLimits.answer),
  }),
  z.object({ op: z.literal("ready") }),
  z.object({ op: z.literal("end") }),
  z.object({
    op: z.literal("answer"),
    level: z.number().int().min(1).max(5),
    answer: z.string().trim().min(1).max(textLimits.answer),
  }),
  z.object({
    op: z.literal("check"),
    check: choices,
    takeaway: z.string().trim().max(textLimits.takeaway),
  }),
  z.object({
    op: z.literal("chat"),
    text: messageText,
    replyTo: z.uuid().optional(),
  }),
  z.object({ op: z.literal("nudge") }),
  z.object({ op: z.literal("voice-token") }),
  z.object({
    op: z.literal("voice"),
    voice: z.enum(["off", "muted", "live", "speaking"]),
  }),
  z.object({
    op: z.literal("signal"),
    to: z.uuid(),
    data: z.object({
      type: z.enum(["offer", "answer"]),
      sdp: z.string().max(30_000),
    }),
  }),
  z.object({ op: z.literal("stt"), consent: z.literal(true) }),
  z.object({ op: z.literal("stop-stt") }),
  // One finished line from the speaker's own browser. Audio never leaves the device.
  z.object({
    op: z.literal("utterance"),
    text: z.string().trim().min(1).max(textLimits.utterance),
    duration: z.number().int().min(0).max(speechTiming.maxUtteranceMs),
    level: z.number().min(0).max(1),
  }),
  z.object({ op: z.literal("language"), language: speechLanguage }),
  // Host moderation. Removed students cannot join again with the same account.
  z.object({ op: z.literal("remove"), user: z.uuid() }),
  z.object({ op: z.literal("lock"), locked: z.boolean() }),
]);

export type RoomCommand = z.infer<typeof roomCommand>;
export type StudyCommand = Extract<
  RoomCommand,
  {
    op:
      | "agenda"
      | "problem"
      | "revisit"
      | "followup"
      | "revise"
      | "advance"
      | "ready"
      | "end"
      | "answer"
      | "check";
  }
>;
export type HostCommand = Extract<RoomCommand, { op: "remove" | "lock" }>;
export type VoiceCommand = Extract<
  RoomCommand,
  { op: "voice" | "signal" | "stop-stt" | "utterance" }
>;
