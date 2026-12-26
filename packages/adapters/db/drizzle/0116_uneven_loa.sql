ALTER TABLE "payments" ADD COLUMN "monthly_amount_minor" integer;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "renews_from" timestamp with time zone;