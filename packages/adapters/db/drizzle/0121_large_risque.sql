CREATE TABLE "climb_companions" (
	"user_id" integer NOT NULL,
	"friend_id" integer NOT NULL,
	"yes" boolean NOT NULL,
	"answered_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "climb_companions_user_id_friend_id_pk" PRIMARY KEY("user_id","friend_id")
);
--> statement-breakpoint
ALTER TABLE "friend_invites" ADD COLUMN "climb" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "climb_companions" ADD CONSTRAINT "climb_companions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "climb_companions" ADD CONSTRAINT "climb_companions_friend_id_users_id_fk" FOREIGN KEY ("friend_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "climb_companions_friend_idx" ON "climb_companions" USING btree ("friend_id");