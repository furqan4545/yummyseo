CREATE TABLE "workspace_dataforseo_keys" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"login" text NOT NULL,
	"encrypted_key" text NOT NULL,
	"created_by_user_id" text,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	CONSTRAINT "workspace_dataforseo_keys_organization_id_unique" UNIQUE("organization_id")
);
--> statement-breakpoint
ALTER TABLE "workspace_dataforseo_keys" ADD CONSTRAINT "workspace_dataforseo_keys_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;