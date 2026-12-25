ALTER TABLE "feature_grants" ADD COLUMN "plan" varchar(50);--> statement-breakpoint
ALTER TABLE "feature_grants" ADD COLUMN "subscription_id" integer;--> statement-breakpoint
ALTER TABLE "promo_codes" ADD COLUMN "plan" varchar(50);--> statement-breakpoint
ALTER TABLE "feature_grants" ADD CONSTRAINT "feature_grants_subscription_id_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."subscriptions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "feature_grants_subscription_idx" ON "feature_grants" USING btree ("subscription_id");