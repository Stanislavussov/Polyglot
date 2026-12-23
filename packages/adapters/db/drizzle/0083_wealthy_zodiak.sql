CREATE TABLE "quick_details" (
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar(80) NOT NULL,
	"source_lang" varchar(16) NOT NULL,
	"section" varchar(20) NOT NULL,
	"lang" varchar(16) NOT NULL,
	"context_key" varchar(32) NOT NULL,
	"lines" text[] NOT NULL,
	"article" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_lookup_sections" (
	"user_id" integer PRIMARY KEY NOT NULL,
	"sections" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "quick_translations_key_idx";--> statement-breakpoint
ALTER TABLE "quick_translations" ADD COLUMN "context_key" varchar(32) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_lookup_sections" ADD CONSTRAINT "user_lookup_sections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "quick_details_key_idx" ON "quick_details" USING btree ("text","source_lang","section","lang","context_key");--> statement-breakpoint
CREATE INDEX "quick_details_created_at_idx" ON "quick_details" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "quick_translations_context_idx" ON "quick_translations" USING btree ("text","source_lang","target_lang","context_key");