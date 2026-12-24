ALTER TABLE "ai_request_latencies" ADD COLUMN "feature" varchar(64);--> statement-breakpoint
ALTER TABLE "ai_request_latencies" ADD COLUMN "channel" varchar(16);--> statement-breakpoint
ALTER TABLE "ai_request_latencies" ADD COLUMN "plan" varchar(32);