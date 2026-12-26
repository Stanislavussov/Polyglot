CREATE TABLE "path_checkups" (
	"user_id" integer NOT NULL,
	"lang" text NOT NULL,
	"day" text NOT NULL,
	"note" jsonb,
	"answer" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "path_checkups_user_id_lang_day_pk" PRIMARY KEY("user_id","lang","day")
);
--> statement-breakpoint
ALTER TABLE "path_checkups" ADD CONSTRAINT "path_checkups_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;