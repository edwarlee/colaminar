CREATE TABLE "discussion_insights" (
	"room_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"insight_json" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "discussion_insights_room_id_user_id_pk" PRIMARY KEY("room_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "discussion_insights" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "voice_summaries" (
	"id" serial PRIMARY KEY NOT NULL,
	"room_id" uuid NOT NULL,
	"concept_id" integer NOT NULL,
	"summary_json" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "voice_summaries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "voice_utterances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"concept_id" integer NOT NULL,
	"content" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone NOT NULL,
	"level" real NOT NULL,
	"is_echo" boolean DEFAULT false NOT NULL,
	"is_summarized" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "voice_utterances" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "room_participants" ADD COLUMN "spoken_ms" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "room_participants" ADD COLUMN "speaking_turns" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "room_participants" ADD COLUMN "speaking_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "speech_language" text DEFAULT 'en' NOT NULL;--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "summarized_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "discussion_insights" ADD CONSTRAINT "discussion_insights_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discussion_insights" ADD CONSTRAINT "discussion_insights_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_summaries" ADD CONSTRAINT "voice_summaries_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_utterances" ADD CONSTRAINT "voice_utterances_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_utterances" ADD CONSTRAINT "voice_utterances_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "voice_summaries_room_id_id_index" ON "voice_summaries" USING btree ("room_id","id");--> statement-breakpoint
CREATE INDEX "voice_utterances_room_id_ended_at_index" ON "voice_utterances" USING btree ("room_id","ended_at");