CREATE TABLE "ai_baseline" (
	"provider" text PRIMARY KEY NOT NULL,
	"through" timestamp with time zone NOT NULL,
	"models" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_baseline" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ai_usage" (
	"id" serial PRIMARY KEY NOT NULL,
	"event_id" integer,
	"session_hash" text,
	"payload" jsonb NOT NULL,
	CONSTRAINT "ai_usage_event_id_unique" UNIQUE("event_id")
);
--> statement-breakpoint
ALTER TABLE "ai_usage" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Mirror existing writers too, including previews running before this release.
-- Only model_call events carry the safe, numeric AI telemetry payload.
CREATE FUNCTION public.capture_ai_usage() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  INSERT INTO public.ai_usage (event_id, session_hash, payload)
  VALUES (NEW.id, md5(NEW.room_id::text), NEW.payload)
  ON CONFLICT (event_id) DO NOTHING;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER capture_ai_usage AFTER INSERT ON public.session_events
FOR EACH ROW WHEN (NEW.event_type = 'model_call')
EXECUTE FUNCTION public.capture_ai_usage();
--> statement-breakpoint
INSERT INTO public.ai_usage (event_id, session_hash, payload)
SELECT id, md5(room_id::text), payload FROM public.session_events
WHERE event_type = 'model_call'
ON CONFLICT (event_id) DO NOTHING;
