CREATE TABLE "pw_uploads" (
	"owner" text PRIMARY KEY NOT NULL,
	"upload" text NOT NULL,
	"content" "bytea" NOT NULL,
	"expires" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pw_uploads" ADD CONSTRAINT "pw_uploads_owner_pw_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."pw_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pw_uploads_expiry" ON "pw_uploads" USING btree ("expires");