CREATE TABLE "friend_invites" (
	"user_id" integer PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "friend_invites_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "friendships" (
	"low_user_id" integer NOT NULL,
	"high_user_id" integer NOT NULL,
	"requested_by" integer NOT NULL,
	"status" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "friendships_low_user_id_high_user_id_pk" PRIMARY KEY("low_user_id","high_user_id")
);
--> statement-breakpoint
CREATE TABLE "learner_profiles" (
	"user_id" integer PRIMARY KEY NOT NULL,
	"nickname" text NOT NULL,
	"nickname_key" text NOT NULL,
	"monster" jsonb NOT NULL,
	"shows_progress" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learner_profiles_nickname_key_unique" UNIQUE("nickname_key")
);
--> statement-breakpoint
CREATE TABLE "shared_dictionaries" (
	"id" serial PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shared_dictionary_people" (
	"shared_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"dictionary_id" integer,
	"joined_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shared_dictionary_people_shared_id_user_id_pk" PRIMARY KEY("shared_id","user_id"),
	CONSTRAINT "shared_dictionary_people_dictionary_id_unique" UNIQUE("dictionary_id")
);
--> statement-breakpoint
CREATE TABLE "shared_dictionary_word_entries" (
	"word_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"entry_id" integer NOT NULL,
	CONSTRAINT "shared_dictionary_word_entries_word_id_user_id_pk" PRIMARY KEY("word_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "shared_dictionary_words" (
	"id" serial PRIMARY KEY NOT NULL,
	"shared_id" integer NOT NULL,
	"original" text NOT NULL,
	"source_lang" varchar(16) NOT NULL,
	"input_type" text NOT NULL,
	"emoji" text,
	"translations" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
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
ALTER TABLE "friend_invites" ADD CONSTRAINT "friend_invites_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_low_user_id_users_id_fk" FOREIGN KEY ("low_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_high_user_id_users_id_fk" FOREIGN KEY ("high_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner_profiles" ADD CONSTRAINT "learner_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_dictionary_people" ADD CONSTRAINT "shared_dictionary_people_shared_id_shared_dictionaries_id_fk" FOREIGN KEY ("shared_id") REFERENCES "public"."shared_dictionaries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_dictionary_people" ADD CONSTRAINT "shared_dictionary_people_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_dictionary_people" ADD CONSTRAINT "shared_dictionary_people_dictionary_id_vocabulary_dictionaries_id_fk" FOREIGN KEY ("dictionary_id") REFERENCES "public"."vocabulary_dictionaries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_dictionary_word_entries" ADD CONSTRAINT "shared_dictionary_word_entries_word_id_shared_dictionary_words_id_fk" FOREIGN KEY ("word_id") REFERENCES "public"."shared_dictionary_words"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_dictionary_word_entries" ADD CONSTRAINT "shared_dictionary_word_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_dictionary_word_entries" ADD CONSTRAINT "shared_dictionary_word_entries_entry_id_vocabulary_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."vocabulary_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_dictionary_words" ADD CONSTRAINT "shared_dictionary_words_shared_id_shared_dictionaries_id_fk" FOREIGN KEY ("shared_id") REFERENCES "public"."shared_dictionaries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_words" ADD CONSTRAINT "shared_words_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_words" ADD CONSTRAINT "shared_words_receiver_id_users_id_fk" FOREIGN KEY ("receiver_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_words" ADD CONSTRAINT "shared_words_saved_entry_id_vocabulary_entries_id_fk" FOREIGN KEY ("saved_entry_id") REFERENCES "public"."vocabulary_entries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "friendships_high_user_idx" ON "friendships" USING btree ("high_user_id");--> statement-breakpoint
CREATE INDEX "friendships_requested_by_idx" ON "friendships" USING btree ("requested_by");--> statement-breakpoint
CREATE INDEX "shared_dictionary_people_user_idx" ON "shared_dictionary_people" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "shared_dictionary_word_entries_entry_idx" ON "shared_dictionary_word_entries" USING btree ("entry_id");--> statement-breakpoint
CREATE INDEX "shared_dictionary_word_entries_user_idx" ON "shared_dictionary_word_entries" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "shared_dictionary_words_word_idx" ON "shared_dictionary_words" USING btree ("shared_id","source_lang","original");--> statement-breakpoint
CREATE INDEX "shared_words_pair_idx" ON "shared_words" USING btree ("sender_id","receiver_id","id");--> statement-breakpoint
CREATE INDEX "shared_words_unseen_idx" ON "shared_words" USING btree ("receiver_id") WHERE "shared_words"."seen_at" is null;--> statement-breakpoint
CREATE INDEX "shared_words_saved_entry_idx" ON "shared_words" USING btree ("saved_entry_id");