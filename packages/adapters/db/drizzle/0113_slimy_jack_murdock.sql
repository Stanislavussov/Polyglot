CREATE TABLE "grammar_topics" (
	"user_id" integer NOT NULL,
	"lang" text NOT NULL,
	"topic_id" text NOT NULL,
	"step" integer NOT NULL,
	"due_on" text,
	"weak" boolean DEFAULT false NOT NULL,
	CONSTRAINT "grammar_topics_user_id_lang_topic_id_pk" PRIMARY KEY("user_id","lang","topic_id")
);
--> statement-breakpoint
CREATE TABLE "study_answer_stats" (
	"ref" text NOT NULL,
	"hash" text NOT NULL,
	"answer" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "study_answer_stats_ref_hash_answer_pk" PRIMARY KEY("ref","hash","answer")
);
--> statement-breakpoint
CREATE TABLE "study_items" (
	"id" text PRIMARY KEY NOT NULL,
	"lang" text NOT NULL,
	"format" integer NOT NULL,
	"hash" text NOT NULL,
	"body" jsonb NOT NULL,
	"retired_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "study_marks" (
	"id" serial PRIMARY KEY NOT NULL,
	"ref" text NOT NULL,
	"hash" text NOT NULL,
	"mark" text NOT NULL,
	"user_id" integer,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "study_progress" (
	"user_id" integer NOT NULL,
	"lang" text NOT NULL,
	"lesson_id" text NOT NULL,
	"part" integer DEFAULT 0 NOT NULL,
	"answers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"content_hash" text NOT NULL,
	"plan" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_day" text,
	CONSTRAINT "study_progress_user_id_lang_lesson_id_pk" PRIMARY KEY("user_id","lang","lesson_id")
);
--> statement-breakpoint
CREATE TABLE "study_texts" (
	"item_id" text NOT NULL,
	"ui_lang" text NOT NULL,
	"body" jsonb NOT NULL,
	CONSTRAINT "study_texts_item_id_ui_lang_pk" PRIMARY KEY("item_id","ui_lang")
);
--> statement-breakpoint
ALTER TABLE "reported_issues" ADD COLUMN "content_ref" text;--> statement-breakpoint
ALTER TABLE "grammar_topics" ADD CONSTRAINT "grammar_topics_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_marks" ADD CONSTRAINT "study_marks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_progress" ADD CONSTRAINT "study_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_texts" ADD CONSTRAINT "study_texts_item_id_study_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."study_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "study_items_lang_idx" ON "study_items" USING btree ("lang");--> statement-breakpoint
CREATE INDEX "study_marks_ref_idx" ON "study_marks" USING btree ("ref");--> statement-breakpoint
CREATE INDEX "ri_content_ref_idx" ON "reported_issues" USING btree ("content_ref") WHERE "reported_issues"."content_ref" is not null;