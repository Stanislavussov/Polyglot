ALTER TABLE "word_review_log" ALTER COLUMN "entry_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "word_review_log" ADD COLUMN "starter_id" varchar(60);--> statement-breakpoint
ALTER TABLE "word_review_log" ADD COLUMN "lang" varchar(8);--> statement-breakpoint
ALTER TABLE "word_review_log" ADD COLUMN "rating" varchar(8);--> statement-breakpoint
ALTER TABLE "word_review_log" ADD COLUMN "misses" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "word_review_log" ADD COLUMN "given" text;--> statement-breakpoint
ALTER TABLE "word_review_log" ADD COLUMN "answer_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "word_review_log_answer_idx" ON "word_review_log" USING btree ("user_id","answer_id");