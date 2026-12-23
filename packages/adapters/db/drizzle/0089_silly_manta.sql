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
ALTER TABLE "shared_dictionary_people" ADD CONSTRAINT "shared_dictionary_people_shared_id_shared_dictionaries_id_fk" FOREIGN KEY ("shared_id") REFERENCES "public"."shared_dictionaries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_dictionary_people" ADD CONSTRAINT "shared_dictionary_people_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_dictionary_people" ADD CONSTRAINT "shared_dictionary_people_dictionary_id_vocabulary_dictionaries_id_fk" FOREIGN KEY ("dictionary_id") REFERENCES "public"."vocabulary_dictionaries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_dictionary_word_entries" ADD CONSTRAINT "shared_dictionary_word_entries_word_id_shared_dictionary_words_id_fk" FOREIGN KEY ("word_id") REFERENCES "public"."shared_dictionary_words"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_dictionary_word_entries" ADD CONSTRAINT "shared_dictionary_word_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_dictionary_word_entries" ADD CONSTRAINT "shared_dictionary_word_entries_entry_id_vocabulary_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."vocabulary_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_dictionary_words" ADD CONSTRAINT "shared_dictionary_words_shared_id_shared_dictionaries_id_fk" FOREIGN KEY ("shared_id") REFERENCES "public"."shared_dictionaries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shared_dictionary_people_user_idx" ON "shared_dictionary_people" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "shared_dictionary_word_entries_entry_idx" ON "shared_dictionary_word_entries" USING btree ("entry_id");--> statement-breakpoint
CREATE INDEX "shared_dictionary_word_entries_user_idx" ON "shared_dictionary_word_entries" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "shared_dictionary_words_word_idx" ON "shared_dictionary_words" USING btree ("shared_id","source_lang","original");