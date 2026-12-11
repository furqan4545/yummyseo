CREATE TABLE `audit_ai_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`audit_id` text NOT NULL,
	`status` text NOT NULL,
	`report_json` text,
	`model` text,
	`error_code` text,
	`audit_completed_at` text,
	`created_by_user_id` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`completed_at` text,
	FOREIGN KEY (`audit_id`) REFERENCES `audits`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `audit_ai_reports_audit_id_idx` ON `audit_ai_reports` (`audit_id`);