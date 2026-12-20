import { z } from "zod";
import { choices, feedbackSchema } from "./contracts";
import { locales } from "./i18n";
import { textLimits } from "./config/limits";

export const demoMessageLimit = 600;
export const historyLimit = 10;
export const choice = z.enum(["heavy", "light", "equal"]);
export type Choice = z.infer<typeof choice>;
const locale = z.enum(locales);
const speaker = z.enum(["Maya", "Leo", "AI"]);
export type Speaker = z.infer<typeof speaker>;
const text = z.string().trim().min(1).max(demoMessageLimit);
const line = z.strictObject({
  author: z.enum([...speaker.options, "visitor"]),
  text,
});
const history = z.array(line).max(historyLimit);
const round = { locale, index: z.union([z.literal(0), z.literal(1)]) };
const prediction = {
  answer: choice,
  confidence: z.number().int().min(1).max(5),
};
export const demoRequest = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("join"), ...round }),
  z.strictObject({
    type: z.literal("review"),
    ...round,
    history,
    ...prediction,
    split: z.boolean(),
  }),
  z.strictObject({
    type: z.literal("chat"),
    ...round,
    history: history.min(1),
    speaker,
    quoted: line.optional(),
    phase: z.enum(["predict", "discuss"]),
  }),
  z.strictObject({ type: z.literal("ready"), ...round, history }),
  z.strictObject({
    type: z.literal("followup"),
    ...round,
    answer: choice,
    question: z.string().trim().min(1).max(textLimits.message),
    thread: z.array(z.strictObject({ question: text, reply: text })).max(4),
  }),
  z.strictObject({
    type: z.literal("revise"),
    ...round,
    revision: z.string().trim().min(1).max(textLimits.answer),
  }),
  z.strictObject({
    type: z.literal("memory"),
    locale,
    history,
    ...prediction,
    transfer: choice.optional(),
    takeaways: z.array(z.string().max(textLimits.takeaway)).max(2),
  }),
]);
export type DemoRequest = z.infer<typeof demoRequest>;
export type Line = z.infer<typeof line>;
export const welcome = z.object({ Maya: text, Leo: text, split: z.boolean() });
export const guidance = z.object({
  reason: text,
  hint: text,
  cue: text,
  Maya: text,
  Leo: text,
});
export const peerChecks = z.object({ Maya: choices, Leo: choices });
// An early finish must never produce a worked answer for an unseen problem.
export function reflection(attempts: number, correct = attempts) {
  return z.object({
    concepts: z
      .array(z.object({ takeaway: text, solution: text }))
      .length(attempts),
    strengths: z.array(text).max(correct),
    revisit: z.array(text).max(2),
    next: text,
  });
}
export const followup = z.object({ reply: text });
export const revision = feedbackSchema.extend({
  verdict: z.enum(["Correct", "Incorrect", "Partially correct"]),
});
export type Reflection = z.infer<ReturnType<typeof reflection>>;
