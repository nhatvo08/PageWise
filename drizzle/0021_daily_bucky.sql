CREATE TABLE `custom_shape_packs` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`group_name` text DEFAULT 'custom' NOT NULL,
	`shape_count` integer DEFAULT 0 NOT NULL,
	`pack_json` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_custom_shape_packs_updated` ON `custom_shape_packs` (`updated_at`);