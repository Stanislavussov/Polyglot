CREATE TABLE "shared_words" (
	"id" serial PRIMARY KEY NOT NULL,
	"sender_id" integer NOT NULL,
	"receiver_id" integer NOT NULL,
	"original" text NOT NULL,
	"source_lang" varchar(16) NOT NULL,
	"input_type" text NOT NULL,
	"emoji" text,
	"translations" jsonb NOT NULL,
	"reaction" text,
	"saved_entry_id" integer,
	"seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shared_words" ADD CONSTRAINT "shared_words_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_words" ADD CONSTRAINT "shared_words_receiver_id_users_id_fk" FOREIGN KEY ("receiver_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_words" ADD CONSTRAINT "shared_words_saved_entry_id_vocabulary_entries_id_fk" FOREIGN KEY ("saved_entry_id") REFERENCES "public"."vocabulary_entries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shared_words_pair_idx" ON "shared_words" USING btree ("sender_id","receiver_id","id");--> statement-breakpoint
CREATE INDEX "shared_words_unseen_idx" ON "shared_words" USING btree ("receiver_id") WHERE "shared_words"."seen_at" is null;--> statement-breakpoint
CREATE INDEX "shared_words_saved_entry_idx" ON "shared_words" USING btree ("saved_entry_id");