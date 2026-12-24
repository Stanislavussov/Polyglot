CREATE TABLE "word_links" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"token" text NOT NULL,
	"word" jsonb NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "word_links_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "shared_words" ADD COLUMN "link_id" integer;--> statement-breakpoint
ALTER TABLE "word_links" ADD CONSTRAINT "word_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "word_links_user_idx" ON "word_links" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "shared_words" ADD CONSTRAINT "shared_words_link_id_word_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."word_links"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "shared_words_link_idx" ON "shared_words" USING btree ("link_id","receiver_id");