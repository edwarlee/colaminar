CREATE TABLE "prepared_problems" (
	"room_id" uuid PRIMARY KEY NOT NULL,
	"fingerprint" text NOT NULL,
	"generated" jsonb,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "prepared_problems" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "prepared_problems" ADD CONSTRAINT "prepared_problems_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;