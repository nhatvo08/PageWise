CREATE TABLE `chat_mcp_servers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`transport` text DEFAULT 'http' NOT NULL,
	`url` text DEFAULT '' NOT NULL,
	`headers_encrypted` text DEFAULT '' NOT NULL,
	`command` text DEFAULT '' NOT NULL,
	`args_json` text DEFAULT '[]' NOT NULL,
	`env_encrypted` text DEFAULT '' NOT NULL,
	`enabled` integer DEFAULT 1 NOT NULL,
	`allowed_tools_json` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_chat_mcp_servers_slug` ON `chat_mcp_servers` (`slug`);--> statement-breakpoint
CREATE INDEX `idx_chat_mcp_servers_enabled` ON `chat_mcp_servers` (`enabled`);