CREATE TABLE `chat_plugins` (
	`id` text PRIMARY KEY NOT NULL,
	`manifest_json` text NOT NULL,
	`enabled` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL
);
