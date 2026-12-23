CREATE TABLE "extension_connections" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"browser" varchar(40) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quick_translations" (
	"id" serial PRIMARY KEY NOT NULL,
	"text" varchar(80) NOT NULL,
	"source_lang" varchar(16) NOT NULL,
	"target_lang" varchar(16) NOT NULL,
	"translation" text NOT NULL,
	"synonyms" text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "extension_connections" ADD CONSTRAINT "extension_connections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "extension_connections_user_idx" ON "extension_connections" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quick_translations_key_idx" ON "quick_translations" USING btree ("text","source_lang","target_lang");--> statement-breakpoint
CREATE INDEX "quick_translations_created_at_idx" ON "quick_translations" USING btree ("created_at");