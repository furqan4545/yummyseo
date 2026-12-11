CREATE TABLE "audit_ai_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"audit_id" text NOT NULL,
	"status" text NOT NULL,
	"report_json" text,
	"model" text,
	"error_code" text,
	"audit_completed_at" text,
	"created_by_user_id" text NOT NULL,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	"completed_at" text
);
--> statement-breakpoint
ALTER TABLE "audit_ai_reports" ADD CONSTRAINT "audit_ai_reports_audit_id_audits_id_fk" FOREIGN KEY ("audit_id") REFERENCES "public"."audits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "audit_ai_reports_audit_id_idx" ON "audit_ai_reports" USING btree ("audit_id");