import { z } from "zod";
import { textLimits } from "./config/limits";
import type { SpeechLanguage } from "./speech";
import type { MaterialSummary } from "./material";

export const nameSchema = z.string().trim().min(1).max(textLimits.displayName);
export const phases = [
  "LOBBY",
  "CONCEPT_INTRO",
  "DIAGNOSTIC_SUBMIT",
  "PEER_EXPLAIN",
  "COMPREHENSION_CHECK",
  "SYNTHESIZING_MEMORY",
  "COMPLETED",
] as const;
export type Phase = (typeof phases)[number];
export const choices = z.enum([
  "Got it",
  "Still fuzzy",
  "Need another example",
]);
export type CheckIn = z.infer<typeof choices>;
export const phaseLabels: Record<Phase, string> = {
  LOBBY: "Lobby",
  CONCEPT_INTRO: "Concept",
  DIAGNOSTIC_SUBMIT: "Private",
  PEER_EXPLAIN: "Explain",
  COMPREHENSION_CHECK: "Check-in",
  SYNTHESIZING_MEMORY: "Preparing Memory",
  COMPLETED: "Completed",
};

// Validated model output and persisted JSON. Keep the Memory field names versioned.
const line = z.string().trim().min(1).max(2400),
  list = z.array(line).max(24);
export const modes = z.enum(["Learn", "Exam"]);
export const formats = z.enum(["Auto", "Multiple choice", "Short answer"]);
export type Format = z.infer<typeof formats>;
export type Mode = z.infer<typeof modes>;
export const agendaItem = z.object({
  name: line,
  difficulty: line,
  format: formats.optional(),
});
export const planSchema = (count: number) =>
  z.object({
    subject: line,
    subject_tags: list,
    concepts: z
      .array(agendaItem.pick({ name: true, difficulty: true }))
      .length(count),
  });
export type Concept = z.infer<typeof agendaItem> & {
  intro: string;
  question: string;
  options?: string[];
  practice?: "Practice" | "Verification" | "Simpler";
  recap?: string;
};
export type Plan = Omit<z.infer<ReturnType<typeof planSchema>>, "concepts"> & {
  mode?: Mode;
  solo?: boolean;
  startedAt?: number;
  concepts: Concept[];
  pending?: { label: string; started: number };
};
export const feedbackSchema = z.object({
  verdict: z.enum(["Correct", "Partially correct", "Incorrect", "Self-review"]),
  reason: line,
  hint: line,
});
export type Feedback = z.infer<typeof feedbackSchema>;
export type PersonalWork = {
  feedback?: Feedback;
  revision?: { answer: string; feedback: Feedback };
  thread?: { question: string; reply: string }[];
};
export const pairingSchema = z.object({
  explainer: z.string().nullable(),
  partners: list,
  cue: line,
  misconceptions: list,
  evaluations: z.array(
    z.object({
      user_id: z.string(),
      feedback: feedbackSchema,
      understood_points: list,
      misconceptions: list,
      mastery_estimate: z.number().min(0).max(1),
    }),
  ),
});
export type Pairing = z.infer<typeof pairingSchema>;
export const memorySchema = z.object({
  schema_version: z.literal("v1"),
  subject: line,
  subject_tags: list,
  session_title: line,
  concepts_covered: z.array(
    z.object({
      concept_id: line,
      name: line,
      difficulty: line,
      // Legacy v1 key for the share of "Got it" check-ins, not a grade.
      group_mastery_score: z.number().min(0).max(1),
      check_in_count: z.number().int().nonnegative().optional(),
      key_takeaway: line,
    }),
  ),
  qa_pairs: z.array(
    z.object({
      concept_id: line,
      question: line,
      ideal_answer: line,
      misconceptions_resolved: z.array(
        z.object({ misconception: line, resolution: line }),
      ),
    }),
  ),
  peer_explanations: z.array(
    z.object({
      concept_id: line,
      explainer_user_id: line,
      listener_user_ids: list,
      explanation_summary: line,
      effectiveness: line,
    }),
  ),
  participant_profiles: z.array(
    z.object({
      user_id: line,
      strengths: list,
      weaknesses: list,
      recommended_next_topics: list,
    }),
  ),
});
export type Memory = z.infer<typeof memorySchema>;

// Spoken discussion. Model notes are keyed by student label during a call and by user ID once stored.
export const grasps = z.enum(["not shown", "struggling", "partial", "solid"]);
export const taskUnderstanding = z.enum(["unclear", "no", "partly", "yes"]);
const count = z.number().int().min(0).max(500);
export const speakerNote = z.object({
  concept_grasp: grasps,
  task_understood: taskUnderstanding,
  sticking_points: z.array(line).max(6),
  explanations: count,
  questions: count,
  responses: count,
});
export type SpeakerNote = z.infer<typeof speakerNote>;
export type DiscussionSummary = {
  topics: string[];
  open_questions: string[];
  students: Record<string, SpeakerNote>;
};
// Visible only to the student it describes.
export type DiscussionInsight = {
  concepts: {
    name: string;
    grasp: z.infer<typeof grasps>;
    task: z.infer<typeof taskUnderstanding>;
    sticking_points: string[];
  }[];
  participation: {
    spoken_seconds: number;
    share: number | null;
    turns: number;
    explanations: number;
    questions: number;
    responses: number;
    transcribed: boolean;
  };
};

// Public API projections. Database rows can contain private information.
export type Profile = {
  id: string;
  name: string;
  guest: boolean;
  university: string;
  consent: boolean;
};
export type Config = {
  deployment: "Production" | "Staging" | "Preview" | "Local";
  version: string;
  cloud: boolean;
  ai: boolean;
  voice: boolean;
  // Whether the server can read page images. Keys and endpoints never leave the server.
  ocr: boolean;
  // Transcription runs in the browser. The server only names the engine and the model host.
  speech: { engine: "moonshine" | "simulated"; models: string };
};
export type AnswerReview = {
  question: string;
  answer: string;
  verdict: Feedback["verdict"];
  options?: string[];
  correctAnswer?: string;
  revision?: PersonalWork["revision"];
};
export const aiCall = z.object({
  stage: z.enum([
    "draft",
    "verify",
    "grade",
    "plan",
    "hint",
    "memory",
    "discussion",
    "revisit",
    "nudge",
    "material",
    "ocr",
  ]),
  cached: z.number().int().nonnegative().nullish(),
  failure: z.enum(["timeout", "error", "invalid"]).optional(),
  model: z.string().min(1),
  ms: z.number().int().nonnegative(),
  input: z.number().int().nonnegative().nullable(),
  output: z.number().int().nonnegative().nullable(),
  thinking: z.number().int().nonnegative().nullish(),
  at: z.number().int().nonnegative(),
});
export type AiCall = z.infer<typeof aiCall>;
export type RecordView = {
  activity?: AiCall[];
  reviews?: Record<string, AnswerReview>;
  id: string;
  date: string;
  summary: Memory;
  discussion: DiscussionInsight | null;
};
export type Member = {
  id: string;
  name: string;
  tone: number;
  online: boolean;
  voice: string;
};
export type Message = {
  created: string;
  replyTo: string | null;
  streaming: boolean;
  id: string;
  kind: string;
  author: string | null;
  text: string;
};
export type RoomView = {
  id: string;
  code: string;
  host: string;
  title: string;
  plan: Plan;
  phase: Phase;
  version: number;
  index: number;
  pdf: boolean;
  materials: MaterialSummary[];
  language: SpeechLanguage;
  members: Member[];
  messages: Message[];
  submitted: number;
  answered: boolean;
  personal?: PersonalWork & { answer: string; correctAnswer?: string };
  spotlight: Omit<Pairing, "evaluations"> | null;
  check: CheckIn | null;
  takeaway: string;
  checks: number;
  mastery: number;
  memoryId: string | null;
  signals: { id: number; from: string; data: RTCSessionDescriptionInit }[];
  retry: boolean;
  locked: boolean;
};

export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
