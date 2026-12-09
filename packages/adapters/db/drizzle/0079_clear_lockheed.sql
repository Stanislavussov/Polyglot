CREATE TABLE "conversation_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" integer NOT NULL,
	"lang" text NOT NULL,
	"topic" text,
	"voice" text NOT NULL,
	"status" text DEFAULT 'live' NOT NULL,
	"speech_seconds" real DEFAULT 0 NOT NULL,
	"review" jsonb,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"review_sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "conversation_turns" (
	"id" serial PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"role" text NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learning_mistakes" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"source" text NOT NULL,
	"session_id" uuid,
	"turn_id" integer,
	"lang" text NOT NULL,
	"context" text NOT NULL,
	"fragment" text NOT NULL,
	"correction" text NOT NULL,
	"category" text NOT NULL,
	"explanation" text NOT NULL,
	"example" text DEFAULT '' NOT NULL,
	"srs_ease_factor" real DEFAULT 2.5 NOT NULL,
	"srs_interval" integer DEFAULT 0 NOT NULL,
	"srs_review_count" integer DEFAULT 0 NOT NULL,
	"srs_streak" integer DEFAULT 0 NOT NULL,
	"srs_due_date" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conversation_sessions" ADD CONSTRAINT "conversation_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_turns" ADD CONSTRAINT "conversation_turns_session_id_conversation_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."conversation_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_mistakes" ADD CONSTRAINT "learning_mistakes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_mistakes" ADD CONSTRAINT "learning_mistakes_session_id_conversation_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."conversation_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "conversation_sessions_user_started_idx" ON "conversation_sessions" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE INDEX "conversation_sessions_unsent_review_idx" ON "conversation_sessions" USING btree ("ended_at") WHERE "conversation_sessions"."review_sent_at" is null and "conversation_sessions"."status" = 'reviewed';--> statement-breakpoint
CREATE INDEX "conversation_turns_session_idx" ON "conversation_turns" USING btree ("session_id","id");--> statement-breakpoint
CREATE INDEX "learning_mistakes_user_due_idx" ON "learning_mistakes" USING btree ("user_id","srs_due_date");--> statement-breakpoint
CREATE INDEX "learning_mistakes_session_idx" ON "learning_mistakes" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "learning_mistakes_turn_idx" ON "learning_mistakes" USING btree ("turn_id");