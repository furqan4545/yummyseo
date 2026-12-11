CREATE TABLE `audit_ai_page_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`audit_id` text NOT NULL,
	`page_url` text NOT NULL,
	`status` text NOT NULL,
	`review_json` text,
	`model` text,
	`error_code` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`audit_id`) REFERENCES `audits`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `audit_ai_page_reviews_audit_page_idx` ON `audit_ai_page_reviews` (`audit_id`,`page_url`);