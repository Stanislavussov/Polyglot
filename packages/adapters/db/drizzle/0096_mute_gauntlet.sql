CREATE TABLE "video_creator_avatars" (
	"language" text NOT NULL,
	"creator_id" text NOT NULL,
	"avatar_url" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "video_creator_avatars_language_creator_id_pk" PRIMARY KEY("language","creator_id")
);
