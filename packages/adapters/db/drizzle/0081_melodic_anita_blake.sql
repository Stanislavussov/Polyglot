ALTER TABLE "conversation_sessions" ADD COLUMN "kind" text DEFAULT 'talk' NOT NULL;--> statement-breakpoint
ALTER TABLE "conversation_sessions" ADD COLUMN "source" text;--> statement-breakpoint
ALTER TABLE "conversation_turns" ADD COLUMN "offset_ms" integer;--> statement-breakpoint
ALTER TABLE "conversation_turns" ADD COLUMN "duration_ms" integer;