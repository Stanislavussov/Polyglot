CREATE TABLE "feature_grants" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"features" jsonb NOT NULL,
	"promo_code" varchar(32),
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	"extended_at" timestamp with time zone,
	"noticed_at" timestamp with time zone,
	"notice_on_site" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "promo_codes" (
	"code" varchar(32) PRIMARY KEY NOT NULL,
	"features" jsonb NOT NULL,
	"days" integer,
	"max_activations" integer,
	"activations" integer DEFAULT 0 NOT NULL,
	"valid_until" timestamp with time zone,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "feature_grants" ADD CONSTRAINT "feature_grants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feature_grants" ADD CONSTRAINT "feature_grants_promo_code_promo_codes_code_fk" FOREIGN KEY ("promo_code") REFERENCES "public"."promo_codes"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "feature_grants_user_code_idx" ON "feature_grants" USING btree ("user_id","promo_code");--> statement-breakpoint
CREATE INDEX "feature_grants_promo_code_idx" ON "feature_grants" USING btree ("promo_code");--> statement-breakpoint
CREATE INDEX "feature_grants_expires_at_idx" ON "feature_grants" USING btree ("expires_at");