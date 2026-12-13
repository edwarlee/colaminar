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
} from "drizzle-orm/pg-core";
import type {
  PersonalWork,
  CheckIn,
  Memory,
  Pairing,
  Plan,
  Phase,
} from "@/lib/contracts";

const id = () => uuid("id").defaultRandom().primaryKey(),
  time = (name = "created_at") =>
    timestamp(name, { withTimezone: true }).defaultNow().notNull();

export const profiles = pgTable("profiles", {
  id: id(),
  name: text("display_name").notNull(),
  guest: boolean("is_anonymous").notNull().default(true),
  university: text("university_name").notNull().default(""),
  consent: boolean("training_consent").notNull().default(false),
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
  pdf: text("source_pdf_path"),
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
}).enableRLS();
const room = () =>
  uuid("room_id")
    .notNull()
    .references(() => rooms.id, { onDelete: "cascade" });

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

export type Participant = typeof participants.$inferSelect;
export type Answer = typeof answers.$inferSelect;
export type StudyRoom = typeof rooms.$inferSelect;
