ALTER TABLE `documents` ADD `media_meta_json` text;--> statement-breakpoint
ALTER TABLE `course_documents` ADD `group_name` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `course_documents` ADD `notes` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `courses` ADD `notebook_config_json` text;--> statement-breakpoint
ALTER TABLE `courses` ADD `study_plan_json` text;--> statement-breakpoint
ALTER TABLE `courses` ADD `knowledge_graph_json` text;