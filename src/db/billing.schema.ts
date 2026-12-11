import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { organization } from "./better-auth-schema";

export const billingCustomerStatus = sqliteTable("billing_customer_status", {
  organizationId: text("organization_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  isPaying: integer("is_paying", { mode: "boolean" }).notNull().default(false),
  paidPlanId: text("paid_plan_id"),
  paidPlanStatus: text("paid_plan_status"),
  // Full Autumn customer payload — escape hatch for any field we don't flatten,
  // queryable via json_extract so we never have to widen this table.
  customerJson: text("customer_json").notNull(),
  syncedAt: text("synced_at").notNull(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(current_timestamp)`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(current_timestamp)`),
});

// AI pages (@/shared/ai-pages): an organization's balance, what it bought,
// and the pages each AI run holds until its result is saved. Written only
// by AiPagesRepository.

export const aiPageBalances = sqliteTable("ai_page_balances", {
  organizationId: text("organization_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  // Pages left to spend. A reservation takes its pages from here at once.
  pages: integer("pages").notNull().default(0),
  updatedAt: text("updated_at").notNull(),
});

export const aiPagePurchases = sqliteTable(
  "ai_page_purchases",
  {
    // One row per paid Stripe Checkout Session: a webhook delivered twice
    // adds its pages once.
    checkoutSessionId: text("checkout_session_id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    packId: text("pack_id").notNull(),
    pages: integer("pages").notNull(),
    // What Stripe charged, in the currency's smallest unit.
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("ai_page_purchases_organization_id_idx").on(table.organizationId),
  ],
);

export const aiPageReservations = sqliteTable(
  "ai_page_reservations",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    // A summary report, or a batch of pages of a whole-site review.
    kind: text("kind", { enum: ["summary", "review"] }).notNull(),
    // Not a foreign key: deleting the audit must not drop a held
    // reservation, whose pages would then never come back.
    auditId: text("audit_id").notNull(),
    pages: integer("pages").notNull(),
    // held until the run ends: settled when its result was saved, returned
    // (pages given back) when it wasn't.
    status: text("status", {
      enum: ["held", "settled", "returned"],
    }).notNull(),
    createdAt: text("created_at").notNull(),
    endedAt: text("ended_at"),
  },
  (table) => [
    index("ai_page_reservations_organization_status_idx").on(
      table.organizationId,
      table.status,
    ),
  ],
);
