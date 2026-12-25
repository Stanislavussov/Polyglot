ALTER TABLE "test_accounts" ADD COLUMN "link_token" varchar(43);--> statement-breakpoint
ALTER TABLE "test_accounts" ADD COLUMN "link_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "test_accounts" ADD COLUMN "link_untold" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "test_accounts" ADD CONSTRAINT "test_accounts_link_token_unique" UNIQUE("link_token");