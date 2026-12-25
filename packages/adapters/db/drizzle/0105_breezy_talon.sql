CREATE TABLE "video_channel_recommendations" (
	"language" text NOT NULL,
	"channel_id" text NOT NULL,
	"name" text NOT NULL,
	"fit" boolean NOT NULL,
	"user_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "video_channel_recommendations_language_channel_id_pk" PRIMARY KEY("language","channel_id")
);
--> statement-breakpoint
CREATE TABLE "video_likes" (
	"user_id" integer NOT NULL,
	"target_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "video_likes_user_id_target_id_pk" PRIMARY KEY("user_id","target_id")
);
--> statement-breakpoint
CREATE TABLE "video_title_translations" (
	"title" varchar(200) NOT NULL,
	"target_lang" varchar(16) NOT NULL,
	"translation" text NOT NULL,
	CONSTRAINT "video_title_translations_title_target_lang_pk" PRIMARY KEY("title","target_lang")
);
--> statement-breakpoint
ALTER TABLE "video_channel_recommendations" ADD CONSTRAINT "video_channel_recommendations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_likes" ADD CONSTRAINT "video_likes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "video_channel_recommendations_user_idx" ON "video_channel_recommendations" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "video_likes_target_idx" ON "video_likes" USING btree ("target_id");