/**
 * The AI pages ledger: each organization's balance, its Stripe purchases,
 * and the pages each AI run holds. Every write that moves the balance
 * either runs in one transaction with the row that records why (a
 * purchase), or follows a single-statement claim (a reservation), so a
 * retry or a second caller can't move it twice. A run that dies between a
 * claim and its balance change can only leave the organization short, never
 * hand out pages: taking pages comes first, recording the reservation
 * second; marking a reservation returned comes first, giving pages back
 * second.
 */
import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { isUniqueViolation } from "@/db/isUniqueViolation";
import { runBatch } from "@/db/runBatch";
import {
  aiPageBalances,
  aiPagePurchases,
  aiPageReservations,
} from "@/db/schema";

type ReservationKind = (typeof aiPageReservations.$inferInsert)["kind"];

async function getBalance(organizationId: string) {
  const [row] = await db
    .select({ pages: aiPageBalances.pages })
    .from(aiPageBalances)
    .where(eq(aiPageBalances.organizationId, organizationId))
    .limit(1);
  return row?.pages ?? 0;
}

async function listPurchases(organizationId: string, limit: number) {
  return db
    .select({
      checkoutSessionId: aiPagePurchases.checkoutSessionId,
      packId: aiPagePurchases.packId,
      pages: aiPagePurchases.pages,
      amountCents: aiPagePurchases.amountCents,
      currency: aiPagePurchases.currency,
      createdAt: aiPagePurchases.createdAt,
    })
    .from(aiPagePurchases)
    .where(eq(aiPagePurchases.organizationId, organizationId))
    .orderBy(desc(aiPagePurchases.createdAt))
    .limit(limit);
}

const addToBalance = (
  executor: typeof db,
  organizationId: string,
  pages: number,
  now: string,
) =>
  executor
    .insert(aiPageBalances)
    .values({ organizationId, pages, updatedAt: now })
    .onConflictDoUpdate({
      target: aiPageBalances.organizationId,
      set: {
        pages: sql`${aiPageBalances.pages} + ${pages}`,
        updatedAt: now,
      },
    });

/**
 * Records a paid Checkout Session and adds its pages, in one transaction.
 * False when the session was recorded before (a repeated webhook): the
 * purchase row's key is the session id, so a second insert fails and takes
 * its balance change down with it.
 */
async function addPurchase(purchase: {
  checkoutSessionId: string;
  organizationId: string;
  packId: string;
  pages: number;
  amountCents: number;
  currency: string;
}) {
  const now = new Date().toISOString();
  try {
    await runBatch((tx) => [
      tx.insert(aiPagePurchases).values({ ...purchase, createdAt: now }),
      addToBalance(tx, purchase.organizationId, purchase.pages, now),
    ]);
    return true;
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}

/**
 * Takes `pages` from the balance for a run, only if the balance covers
 * them: the check and the decrement are one statement, so two runs can't
 * both spend the same pages. False, and nothing taken, when it doesn't.
 */
async function reserve(reservation: {
  id: string;
  organizationId: string;
  kind: ReservationKind;
  auditId: string;
  pages: number;
}) {
  const now = new Date().toISOString();
  const taken = await db
    .update(aiPageBalances)
    .set({
      pages: sql`${aiPageBalances.pages} - ${reservation.pages}`,
      updatedAt: now,
    })
    .where(
      and(
        eq(aiPageBalances.organizationId, reservation.organizationId),
        gte(aiPageBalances.pages, reservation.pages),
      ),
    )
    .returning({ pages: aiPageBalances.pages });
  if (taken.length === 0) return false;
  try {
    await db
      .insert(aiPageReservations)
      .values({ ...reservation, status: "held", createdAt: now });
  } catch (error) {
    // Nothing holds the pages, so they go back now.
    await addToBalance(db, reservation.organizationId, reservation.pages, now);
    throw error;
  }
  return true;
}

/**
 * Ends a held reservation: "settled" keeps its pages spent, "returned" gives
 * them back. Only a held reservation ends, so it ends once; false when it
 * had ended already.
 */
async function end(id: string, outcome: "settled" | "returned") {
  const now = new Date().toISOString();
  const [ended] = await db
    .update(aiPageReservations)
    .set({ status: outcome, endedAt: now })
    .where(
      and(eq(aiPageReservations.id, id), eq(aiPageReservations.status, "held")),
    )
    .returning({
      organizationId: aiPageReservations.organizationId,
      pages: aiPageReservations.pages,
    });
  if (!ended) return false;
  if (outcome === "returned") {
    await addToBalance(db, ended.organizationId, ended.pages, now);
  }
  return true;
}

/** The organization's reservations still held since before `before`. */
async function heldSince(organizationId: string, before: string) {
  const rows = await db
    .select({ id: aiPageReservations.id })
    .from(aiPageReservations)
    .where(
      and(
        eq(aiPageReservations.organizationId, organizationId),
        eq(aiPageReservations.status, "held"),
        lt(aiPageReservations.createdAt, before),
      ),
    );
  return rows.map((row) => row.id);
}

export const AiPagesRepository = {
  getBalance,
  listPurchases,
  addPurchase,
  reserve,
  end,
  heldSince,
} as const;
