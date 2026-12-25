CREATE TABLE "onboarding_demo_words" (
	"source_lang" text NOT NULL,
	"position" integer NOT NULL,
	"headword" text NOT NULL,
	"emoji" text NOT NULL,
	"input_type" text NOT NULL,
	"content" jsonb NOT NULL,
	CONSTRAINT "onboarding_demo_words_source_lang_headword_pk" PRIMARY KEY("source_lang","headword")
);
