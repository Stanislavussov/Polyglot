CREATE TABLE "daily_words" (
	"id" serial PRIMARY KEY NOT NULL,
	"level" varchar(2) NOT NULL,
	"position" integer NOT NULL,
	"texts" jsonb NOT NULL,
	"meanings" jsonb NOT NULL,
	"examples" jsonb NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "daily_words_turn_idx" ON "daily_words" USING btree ("level","position");