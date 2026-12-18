CREATE TABLE `pw_attempts` (
	`bucket` text PRIMARY KEY NOT NULL,
	`hits` integer NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `pw_attempts_expiry` ON `pw_attempts` (`expires`);--> statement-breakpoint
CREATE TABLE `pw_sessions` (
	`digest` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `pw_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `pw_sessions_expiry` ON `pw_sessions` (`expires`);--> statement-breakpoint
CREATE TABLE `pw_users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`password` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pw_users_email_unique` ON `pw_users` (`email`);