CREATE TABLE "learner_rewards" (
	"user_id" integer NOT NULL,
	"reward" text NOT NULL,
	"earned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"seen_at" timestamp with time zone,
	CONSTRAINT "learner_rewards_user_id_reward_pk" PRIMARY KEY("user_id","reward")
);
--> statement-breakpoint
CREATE TABLE "shared_dictionary_additions" (
	"id" serial PRIMARY KEY NOT NULL,
	"shared_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"original" text NOT NULL,
	"source_lang" varchar(16) NOT NULL,
	"day" date NOT NULL,
	"removed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "shared_dictionaries" ADD COLUMN "team_days" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "learner_rewards" ADD CONSTRAINT "learner_rewards_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_dictionary_additions" ADD CONSTRAINT "shared_dictionary_additions_shared_id_shared_dictionaries_id_fk" FOREIGN KEY ("shared_id") REFERENCES "public"."shared_dictionaries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_dictionary_additions" ADD CONSTRAINT "shared_dictionary_additions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "shared_dictionary_additions_word_idx" ON "shared_dictionary_additions" USING btree ("shared_id","source_lang","original");--> statement-breakpoint
CREATE INDEX "shared_dictionary_additions_user_idx" ON "shared_dictionary_additions" USING btree ("user_id");