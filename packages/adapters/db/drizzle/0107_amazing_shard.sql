CREATE TABLE "onboarding_demo_translations" (
	"source_lang" text NOT NULL,
	"headword" text NOT NULL,
	"emoji" text NOT NULL,
	"translations" jsonb NOT NULL,
	CONSTRAINT "onboarding_demo_translations_source_lang_headword_pk" PRIMARY KEY("source_lang","headword")
);
