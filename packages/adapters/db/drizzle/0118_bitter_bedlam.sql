ALTER TABLE "learning_paths" ADD COLUMN "advised_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "learning_paths" ADD COLUMN "advice" jsonb;