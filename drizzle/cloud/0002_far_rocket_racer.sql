CREATE TABLE "pw_invites" (
	"id" text PRIMARY KEY NOT NULL,
	"code_digest" text NOT NULL,
	"email" text,
	"role" text DEFAULT 'user' NOT NULL,
	"max_uses" integer DEFAULT 1 NOT NULL,
	"uses" integer DEFAULT 0 NOT NULL,
	"expires" bigint NOT NULL,
	"created_by" text,
	"revoked_at" bigint,
	"created_at" bigint NOT NULL,
	CONSTRAINT "pw_invites_code_digest_unique" UNIQUE("code_digest")
);
--> statement-breakpoint
CREATE TABLE "pw_oauth_accounts" (
	"provider" text NOT NULL,
	"provider_user_id" text NOT NULL,
	"owner" text NOT NULL,
	"email" text NOT NULL,
	"created_at" bigint NOT NULL,
	CONSTRAINT "pw_oauth_accounts_provider_provider_user_id_pk" PRIMARY KEY("provider","provider_user_id")
);
--> statement-breakpoint
CREATE TABLE "pw_system_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pw_verification_tokens" (
	"digest" text PRIMARY KEY NOT NULL,
	"owner" text NOT NULL,
	"purpose" text NOT NULL,
	"payload" text,
	"expires" bigint NOT NULL,
	"used_at" bigint,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pw_users" ALTER COLUMN "password" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "pw_sessions" ADD COLUMN "user_agent" text;--> statement-breakpoint
ALTER TABLE "pw_sessions" ADD COLUMN "ip" text;--> statement-breakpoint
ALTER TABLE "pw_sessions" ADD COLUMN "created_at" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pw_sessions" ADD COLUMN "last_seen_at" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pw_sessions" ADD COLUMN "remember_me" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pw_users" ADD COLUMN "display_name" text;--> statement-breakpoint
ALTER TABLE "pw_users" ADD COLUMN "avatar" text;--> statement-breakpoint
ALTER TABLE "pw_users" ADD COLUMN "role" text DEFAULT 'user' NOT NULL;--> statement-breakpoint
ALTER TABLE "pw_users" ADD COLUMN "status" text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "pw_users" ADD COLUMN "email_verified_at" bigint;--> statement-breakpoint
ALTER TABLE "pw_users" ADD COLUMN "created_at" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pw_users" ADD COLUMN "updated_at" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pw_invites" ADD CONSTRAINT "pw_invites_created_by_pw_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."pw_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pw_oauth_accounts" ADD CONSTRAINT "pw_oauth_accounts_owner_pw_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."pw_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pw_verification_tokens" ADD CONSTRAINT "pw_verification_tokens_owner_pw_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."pw_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pw_oauth_owner" ON "pw_oauth_accounts" USING btree ("owner");--> statement-breakpoint
CREATE INDEX "pw_verification_tokens_expiry" ON "pw_verification_tokens" USING btree ("expires");--> statement-breakpoint
CREATE INDEX "pw_verification_tokens_owner_purpose" ON "pw_verification_tokens" USING btree ("owner","purpose");--> statement-breakpoint
CREATE INDEX "pw_sessions_owner" ON "pw_sessions" USING btree ("owner");