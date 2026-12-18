CREATE TABLE "pw_attempts" (
	"bucket" text PRIMARY KEY NOT NULL,
	"hits" integer NOT NULL,
	"expires" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pw_files" (
	"owner" text NOT NULL,
	"name" text NOT NULL,
	"content" "bytea" NOT NULL,
	"size" integer NOT NULL,
	CONSTRAINT "pw_files_owner_name_pk" PRIMARY KEY("owner","name")
);
--> statement-breakpoint
CREATE TABLE "pw_sessions" (
	"digest" text PRIMARY KEY NOT NULL,
	"owner" text NOT NULL,
	"expires" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pw_users" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"password" text NOT NULL,
	CONSTRAINT "pw_users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "pw_files" ADD CONSTRAINT "pw_files_owner_pw_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."pw_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pw_sessions" ADD CONSTRAINT "pw_sessions_owner_pw_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."pw_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pw_attempts_expiry" ON "pw_attempts" USING btree ("expires");--> statement-breakpoint
CREATE INDEX "pw_sessions_expiry" ON "pw_sessions" USING btree ("expires");