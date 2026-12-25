CREATE TABLE "video_creator_abouts" (
	"language" text NOT NULL,
	"creator_id" text NOT NULL,
	"reader_lang" text NOT NULL,
	"about" text NOT NULL,
	CONSTRAINT "video_creator_abouts_language_creator_id_reader_lang_pk" PRIMARY KEY("language","creator_id","reader_lang")
);
--> statement-breakpoint
CREATE TABLE "video_fresh_picks" (
	"language" text PRIMARY KEY NOT NULL,
	"day" text NOT NULL,
	"videos" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "video_creator_avatars" ALTER COLUMN "avatar_url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "video_creator_avatars" ADD COLUMN "description" text;