ALTER TABLE "shared_words" ADD COLUMN "reaction_new_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shared_words" ADD COLUMN "reaction_told_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "shared_words_new_reaction_idx" ON "shared_words" USING btree ("sender_id") WHERE "shared_words"."reaction_new_at" is not null;