ALTER TABLE "room_messages" ADD COLUMN "reply_to" uuid;--> statement-breakpoint
ALTER TABLE "room_messages" ADD COLUMN "streaming" boolean DEFAULT false NOT NULL;