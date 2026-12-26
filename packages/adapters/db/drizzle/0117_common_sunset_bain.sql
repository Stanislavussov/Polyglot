ALTER TABLE "user_language_settings" ADD COLUMN "learning_topics" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "word_picker_runs" ADD COLUMN "topic" text;