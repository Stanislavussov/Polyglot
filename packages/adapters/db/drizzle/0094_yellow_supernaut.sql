CREATE TABLE "shown_daily_words" (
	"user_id" integer NOT NULL,
	"day" date NOT NULL,
	"daily_word_id" integer NOT NULL,
	"lang" varchar(8) NOT NULL,
	"goal_level" varchar(2) NOT NULL,
	CONSTRAINT "shown_daily_words_user_id_day_pk" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
ALTER TABLE "shown_daily_words" ADD CONSTRAINT "shown_daily_words_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shown_daily_words" ADD CONSTRAINT "shown_daily_words_daily_word_id_daily_words_id_fk" FOREIGN KEY ("daily_word_id") REFERENCES "public"."daily_words"("id") ON DELETE cascade ON UPDATE no action;