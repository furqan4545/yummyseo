CREATE TABLE `workspace_dataforseo_keys` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`login` text NOT NULL,
	`encrypted_key` text NOT NULL,
	`created_by_user_id` text,
	`created_at` text DEFAULT (current_timestamp) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `workspace_dataforseo_keys_organization_id_unique` ON `workspace_dataforseo_keys` (`organization_id`);