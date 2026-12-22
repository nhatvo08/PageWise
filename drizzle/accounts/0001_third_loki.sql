CREATE TABLE `pw_invites` (
	`id` text PRIMARY KEY NOT NULL,
	`code_digest` text NOT NULL,
	`email` text,
	`role` text DEFAULT 'user' NOT NULL,
	`max_uses` integer DEFAULT 1 NOT NULL,
	`uses` integer DEFAULT 0 NOT NULL,
	`expires` integer NOT NULL,
	`created_by` text,
	`revoked_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `pw_users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pw_invites_code_digest_unique` ON `pw_invites` (`code_digest`);--> statement-breakpoint
CREATE TABLE `pw_oauth_accounts` (
	`provider` text NOT NULL,
	`provider_user_id` text NOT NULL,
	`owner` text NOT NULL,
	`email` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`provider`, `provider_user_id`),
	FOREIGN KEY (`owner`) REFERENCES `pw_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `pw_oauth_owner` ON `pw_oauth_accounts` (`owner`);--> statement-breakpoint
CREATE TABLE `pw_system_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `pw_verification_tokens` (
	`digest` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`purpose` text NOT NULL,
	`payload` text,
	`expires` integer NOT NULL,
	`used_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `pw_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `pw_verification_tokens_expiry` ON `pw_verification_tokens` (`expires`);--> statement-breakpoint
CREATE INDEX `pw_verification_tokens_owner_purpose` ON `pw_verification_tokens` (`owner`,`purpose`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_pw_users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`password` text,
	`display_name` text,
	`avatar` text,
	`role` text DEFAULT 'user' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`email_verified_at` integer,
	`created_at` integer DEFAULT 0 NOT NULL,
	`updated_at` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_pw_users`("id", "email", "password") SELECT "id", "email", "password" FROM `pw_users`;--> statement-breakpoint
DROP TABLE `pw_users`;--> statement-breakpoint
ALTER TABLE `__new_pw_users` RENAME TO `pw_users`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `pw_users_email_unique` ON `pw_users` (`email`);--> statement-breakpoint
ALTER TABLE `pw_sessions` ADD `user_agent` text;--> statement-breakpoint
ALTER TABLE `pw_sessions` ADD `ip` text;--> statement-breakpoint
ALTER TABLE `pw_sessions` ADD `created_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `pw_sessions` ADD `last_seen_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `pw_sessions` ADD `remember_me` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `pw_sessions_owner` ON `pw_sessions` (`owner`);