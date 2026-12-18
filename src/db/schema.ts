import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  jsonb,
  primaryKey,
  timestamp,
  serial,
  index,
  real,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type {
  AiCall,
  Concept,
  PersonalWork,
  CheckIn,
  Memory,
  Pairing,
  Plan,
  Phase,
  DiscussionSummary,
  DiscussionInsight,
} from "@/lib/contracts";
import type { SpeechLanguage } from "@/lib/speech";
import type { MaterialSummary } from "@/lib/material";

const id = () => uuid("id").defaultRandom().primaryKey(),
  time = (name = "created_at") =>
    timestamp(name, { withTimezone: true }).defaultNow().notNull();

export const profiles = pgTable("profiles", {
  id: id(),
  name: text("display_name").notNull(),
  guest: boolean("is_anonymous").notNull().default(true),
  university: text("university_name").notNull().default(""),
  consent: boolean("training_consent").notNull().default(false),
  // When training consent last changed and which privacy text was shown (Art. 7(1) GDPR).
  consentAt: timestamp("training_consent_at", { withTimezone: true }),
  consentVersion: text("consent_version"),
  created: time(),
  email: text("local_email").unique(),
  password: text("local_hash"),
}).enableRLS();
const user = () =>
  uuid("user_id")
    .references(() => profiles.id, { onDelete: "cascade" })
    .notNull();

export const sessions = pgTable("local_sessions", {
  hash: text("hash").primaryKey(),
  user: user(),
  created: time(),
}).enableRLS();

// Separate from the study plan, which is returned verbatim to every room member.
export type AnswerKey = { answer: string; explanation: string; hint: string };

export const rooms = pgTable("rooms", {
  id: id(),
  code: text("code").unique().notNull(),
  host: uuid("host_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  plan: jsonb("study_plan_json").$type<Plan>().notNull(),
  answerKeys: jsonb("answer_keys")
    .$type<Record<string, AnswerKey>>()
    .notNull()
    .default({}),
  source: text("source_material_text").notNull(),
  // Older rooms stored one uploaded PDF. New rooms keep only the extracted text.
  pdf: text("source_pdf_path"),
  materials: jsonb("source_materials")
    .$type<MaterialSummary[]>()
    .notNull()
    .default([]),
  parents: uuid("parent_memory_ids").array().notNull(),
  phase: text("phase").$type<Phase>().notNull().default("LOBBY"),
  version: integer("state_version").notNull().default(0),
  idx: integer("current_concept_index").notNull().default(0),
  spotlight: jsonb("spotlight").$type<Omit<Pairing, "evaluations">>(),
  created: time(),
  changed: time("changed_at"),
  nudged: time("nudged_at"),
  ended: timestamp("ended_at", { withTimezone: true }),
  excluded: boolean("training_excluded").default(false).notNull(),
  language: text("speech_language")
    .$type<SpeechLanguage>()
    .notNull()
    .default("en"),
  summarized: timestamp("summarized_at", { withTimezone: true }),
  // The host can close a room to new students and remove anyone who joined.
  locked: boolean("is_locked").notNull().default(false),
  removed: uuid("removed_user_ids")
    .array()
    .notNull()
    .default(sql`'{}'::uuid[]`),
}).enableRLS();
const room = () =>
  uuid("room_id")
    .notNull()
    .references(() => rooms.id, { onDelete: "cascade" });

// Only the server can see speculative questions and keys, never room snapshots.
export const preparedProblems = pgTable("prepared_problems", {
  room: room().primaryKey(),
  fingerprint: text("fingerprint").notNull(),
  generated: jsonb("generated").$type<{ concept: Concept; key?: AnswerKey }>(),
  started: time("started_at"),
}).enableRLS();

export const participants = pgTable(
  "room_participants",
  {
    room: room(),
    user: user(),
    name: text("display_name_snapshot").notNull(),
    tone: integer("tone").notNull(),
    seen: time("last_seen"),
    voice: text("voice").notNull().default("off"),
    stt: boolean("voice_transcription_consent").notNull().default(false),
    sttAt: timestamp("transcription_consent_at", { withTimezone: true }),
    // Voice activity counts for everyone in voice. It never stores audio or text.
    spokenMs: integer("spoken_ms").notNull().default(0),
    turns: integer("speaking_turns").notNull().default(0),
    speakingSince: timestamp("speaking_since", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.room, t.user] })],
).enableRLS();

export const messages = pgTable(
  "room_messages",
  {
    id: id(),
    room: room(),
    author: uuid("user_id").references(() => profiles.id, {
      onDelete: "cascade",
    }),
    kind: text("sender_type").notNull(),
    replyTo: uuid("reply_to"),
    streaming: boolean("streaming").notNull().default(false),
    text: text("content").notNull(),
    created: time(),
  },
  (t) => [index().on(t.room, t.created)],
).enableRLS();

export const answers = pgTable(
  "diagnostic_submissions",
  {
    room: room(),
    user: user(),
    idx: integer("concept_id").notNull(),
    answer: text("answer_text"),
    level: integer("confidence_before"),
    check: text("check_in").$type<CheckIn>(),
    takeaway: text("takeaway"),
    evaluation: jsonb("ai_evaluation").$type<
      Pairing["evaluations"][number] & PersonalWork
    >(),
    created: time(),
  },
  (t) => [primaryKey({ columns: [t.room, t.user, t.idx] })],
).enableRLS();

export const memories = pgTable("session_memories", {
  id: id(),
  room: room().unique(),
  summary: jsonb("summary_json").$type<Memory>().notNull(),
  created: time(),
}).enableRLS();

export const links = pgTable(
  "user_memory_links",
  {
    user: user(),
    memory: uuid("memory_id")
      .notNull()
      .references(() => memories.id, { onDelete: "cascade" }),
    personal: jsonb("personal")
      .$type<Memory["participant_profiles"][number]>()
      .notNull(),
  },
  (t) => [primaryKey({ columns: [t.user, t.memory] })],
).enableRLS();

export const events = pgTable(
  "session_events",
  {
    id: serial("id").primaryKey(),
    room: room(),
    author: uuid("actor_user_id").references(() => profiles.id, {
      onDelete: "cascade",
    }),
    type: text("event_type").notNull(),
    phase: text("phase").notNull(),
    idx: integer("concept_id").notNull(),
    payload: jsonb("payload").notNull(),
    created: time(),
  },
  (t) => [index().on(t.room, t.id)],
).enableRLS();

// Site counters survive room cleanup. No user, prompt, answer or room ID.
export const aiUsage = pgTable("ai_usage", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id").unique(),
  session: text("session_hash"),
  payload: jsonb("payload").$type<AiCall>().notNull(),
}).enableRLS();

// A single replaceable provider snapshot per database, never one per user.
export const aiBaseline = pgTable("ai_baseline", {
  provider: text("provider").primaryKey(),
  through: timestamp("through", { withTimezone: true }).notNull(),
  models: jsonb("models").$type<{
    model: string;
    input: number;
    cached: number;
    output: number;
  }[]>().notNull(),
}).enableRLS();

export const signals = pgTable("local_signals", {
  id: serial("id").primaryKey(),
  room: room(),
  from: user(),
  to: uuid("recipient")
    .references(() => profiles.id, { onDelete: "cascade" })
    .notNull(),
  data: jsonb("description").$type<RTCSessionDescriptionInit>().notNull(),
  created: time(),
}).enableRLS();

// Raw lines from consenting speakers. Deleted when the session completes.
export const utterances = pgTable(
  "voice_utterances",
  {
    id: id(),
    room: room(),
    user: user(),
    idx: integer("concept_id").notNull(),
    text: text("content").notNull(),
    started: timestamp("started_at", { withTimezone: true }).notNull(),
    ended: timestamp("ended_at", { withTimezone: true }).notNull(),
    level: real("level").notNull(),
    echo: boolean("is_echo").notNull().default(false),
    summarized: boolean("is_summarized").notNull().default(false),
  },
  (t) => [index().on(t.room, t.ended)],
).enableRLS();

// Server-only model notes. Never returned by the API.
export const summaries = pgTable(
  "voice_summaries",
  {
    id: serial("id").primaryKey(),
    room: room(),
    idx: integer("concept_id").notNull(),
    summary: jsonb("summary_json").$type<DiscussionSummary>().notNull(),
    created: time(),
  },
  (t) => [index().on(t.room, t.id)],
).enableRLS();

export const insights = pgTable(
  "discussion_insights",
  {
    room: room(),
    user: user(),
    insight: jsonb("insight_json").$type<DiscussionInsight>().notNull(),
    created: time(),
  },
  (t) => [primaryKey({ columns: [t.room, t.user] })],
).enableRLS();

// Shared request counters. In-memory counters reset whenever a serverless instance starts.
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  reset: timestamp("reset_at", { withTimezone: true }).notNull(),
}).enableRLS();

export type Participant = typeof participants.$inferSelect;
export type Utterance = typeof utterances.$inferSelect;
export type Answer = typeof answers.$inferSelect;
export type StudyRoom = typeof rooms.$inferSelect;
