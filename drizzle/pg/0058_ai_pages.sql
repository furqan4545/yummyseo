CREATE TABLE "ai_page_balances" (
	"organization_id" text PRIMARY KEY NOT NULL,
	"pages" integer DEFAULT 0 NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_page_purchases" (
	"checkout_session_id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"pack_id" text NOT NULL,
	"pages" integer NOT NULL,
	"amount_cents" integer NOT NULL,
	"currency" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_page_reservations" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"kind" text NOT NULL,
	"audit_id" text NOT NULL,
	"pages" integer NOT NULL,
	"status" text NOT NULL,
	"created_at" text NOT NULL,
	"ended_at" text
);
--> statement-breakpoint
ALTER TABLE "ai_page_balances" ADD CONSTRAINT "ai_page_balances_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_page_purchases" ADD CONSTRAINT "ai_page_purchases_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_page_reservations" ADD CONSTRAINT "ai_page_reservations_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_page_purchases_organization_id_idx" ON "ai_page_purchases" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "ai_page_reservations_organization_status_idx" ON "ai_page_reservations" USING btree ("organization_id","status");