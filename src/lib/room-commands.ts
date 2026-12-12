import { z } from "zod";
import { choices } from "./contracts";
import { textLimits } from "./config/limits";

// The operation comes from the URL. Callers supply only the fields for that operation.
// The room hook adds the observed version to study actions before sending them.
const messageText = z.string().trim().min(1).max(textLimits.message);
export const roomCommand = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("view"),
    after: z.number().int().nonnegative().default(0),
  }),
  z.object({ op: z.literal("advance") }),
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
    takeaway: z.string().max(textLimits.takeaway),
  }),
  z.object({ op: z.literal("chat"), text: messageText }),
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
  z.object({ op: z.literal("stt-token"), consent: z.literal(true) }),
  z.object({ op: z.literal("stop-stt") }),
  z.object({ op: z.literal("transcripts"), text: messageText }),
]);

export type RoomCommand = z.infer<typeof roomCommand>;
export type StudyCommand = Extract<
  RoomCommand,
  { op: "advance" | "ready" | "end" | "answer" | "check" }
>;
export type VoiceCommand = Extract<
  RoomCommand,
  { op: "voice" | "signal" | "stop-stt" | "transcripts" }
>;
