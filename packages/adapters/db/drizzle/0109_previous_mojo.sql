CREATE TABLE "placement_results" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"lang" text NOT NULL,
	"from_level" text,
	"to_level" text,
	"answers" text NOT NULL,
	"missed" text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "placement_results" ADD CONSTRAINT "placement_results_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "placement_results_user_lang_idx" ON "placement_results" USING btree ("user_id","lang","created_at");