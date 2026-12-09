CREATE TABLE "reported_issue_screenshots" (
	"issue_id" integer PRIMARY KEY NOT NULL,
	"mime" text NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reported_issues" ADD COLUMN "area" text;--> statement-breakpoint
ALTER TABLE "reported_issue_screenshots" ADD CONSTRAINT "reported_issue_screenshots_issue_id_reported_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "public"."reported_issues"("id") ON DELETE cascade ON UPDATE no action;