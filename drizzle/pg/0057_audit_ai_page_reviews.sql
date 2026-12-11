CREATE TABLE "audit_ai_page_reviews" (
	"id" text PRIMARY KEY NOT NULL,
	"audit_id" text NOT NULL,
	"page_url" text NOT NULL,
	"status" text NOT NULL,
	"review_json" text,
	"model" text,
	"error_code" text,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_ai_page_reviews" ADD CONSTRAINT "audit_ai_page_reviews_audit_id_audits_id_fk" FOREIGN KEY ("audit_id") REFERENCES "public"."audits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "audit_ai_page_reviews_audit_page_idx" ON "audit_ai_page_reviews" USING btree ("audit_id","page_url");