/**
 * AI pages on hosted YummySEO: what an organization has, buying more through
 * Stripe Checkout, and spending them on audit AI runs. A run reserves its
 * pages before the model call, settles them once its result is saved, and
 * gives them back when it fails, so a failed run is free. Self-hosted runs
 * are on the operator's own OpenRouter key and reserve nothing.
 */
import { z } from "zod";
import { normalizeAuthRedirect } from "@/lib/auth-redirect";
import type { EnsuredUserContext } from "@/middleware/ensure-user/types";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { AiPagesRepository } from "@/server/billing/ai-pages/AiPagesRepository";
import { AppError, describeError } from "@/server/lib/errors";
import {
  getOptionalEnvValue,
  isHostedServerAuthMode,
} from "@/server/lib/runtime-env";
import { aiPagesText, findPagePack, pagesText } from "@/shared/ai-pages";
import { isGuestEmail } from "@/shared/guest-account";

/**
 * A reservation still held this long belongs to a run that died before it
 * could settle or return it (a run's step times out after 5 minutes): its
 * pages go back, as a failed run's do.
 */
const RESERVATION_TTL_MS = 30 * 60_000;
const PURCHASES_SHOWN = 50;
const STRIPE_API = "https://api.stripe.com/v1";

/** Gives back the organization's reservations whose runs died. */
async function returnExpired(organizationId: string) {
  const before = new Date(Date.now() - RESERVATION_TTL_MS).toISOString();
  for (const id of await AiPagesRepository.heldSince(organizationId, before)) {
    await AiPagesRepository.end(id, "returned");
  }
}

async function getBalance(organizationId: string) {
  await returnExpired(organizationId);
  return AiPagesRepository.getBalance(organizationId);
}

/** The balance and the purchases, newest first, as the billing page shows. */
async function getAccount(organizationId: string) {
  const balance = await getBalance(organizationId);
  const purchases = await AiPagesRepository.listPurchases(
    organizationId,
    PURCHASES_SHOWN,
  );
  return { balance, purchases };
}

function insufficient(needed: number, balance: number) {
  return new AppError(
    "INSUFFICIENT_CREDITS",
    `This needs ${aiPagesText(needed)} and you have ${aiPagesText(balance)}. Buy pages to run it.`,
  );
}

/**
 * Refuses a run that needs more pages than the organization has, before
 * anything is queued. Hosted only.
 */
async function requireBalance(organizationId: string, needed: number) {
  if (!(await isHostedServerAuthMode())) return;
  const balance = await getBalance(organizationId);
  if (balance < needed) throw insufficient(needed, balance);
}

/**
 * Takes a run's pages before its model call. Returns the reservation to
 * settle or return, or null when there is nothing to pay (self-hosted, or
 * no pages). Throws INSUFFICIENT_CREDITS when the balance falls short.
 */
async function reserve(input: {
  organizationId: string;
  kind: "summary" | "review";
  auditId: string;
  pages: number;
}): Promise<string | null> {
  if (!(await isHostedServerAuthMode()) || input.pages <= 0) return null;
  await returnExpired(input.organizationId);
  const id = crypto.randomUUID();
  if (await AiPagesRepository.reserve({ id, ...input })) return id;
  throw insufficient(
    input.pages,
    await AiPagesRepository.getBalance(input.organizationId),
  );
}

/**
 * Ends a run's reservation: settled once its result is saved, returned when
 * it wasn't. Never throws: a reservation that can't be ended now stays held
 * and goes back when it expires, so the run is free rather than lost.
 */
async function end(
  reservationId: string | null | undefined,
  outcome: "settled" | "returned",
) {
  if (!reservationId) return;
  try {
    await AiPagesRepository.end(reservationId, outcome);
  } catch (error) {
    console.error("ai_pages:end_failed", {
      reservationId,
      outcome,
      error: describeError(error),
    });
  }
}

const checkoutSessionSchema = z.object({ url: z.url() });

/**
 * A Stripe Checkout link for one pack. Only a signed-in member who manages
 * billing buys, for their organization: a guest's receipt would go to a
 * placeholder address. The price comes from PAGE_PACKS, never the client,
 * and the session names the organization and pack for the webhook.
 */
async function createCheckout(
  caller: Pick<
    EnsuredUserContext,
    "organizationId" | "role" | "userEmail" | "userId"
  >,
  input: { packId: string; returnTo: string; origin: string },
) {
  if (!(await isHostedServerAuthMode())) throw new AppError("NOT_FOUND");
  if (isGuestEmail(caller.userEmail)) {
    throw new AppError("SIGN_IN_REQUIRED", "Sign in to buy pages.");
  }
  requireOrgPermission(caller, { billing: ["manage"] });
  const pack = findPagePack(input.packId);
  if (!pack) throw new AppError("VALIDATION_ERROR", "Unknown page pack.");
  const secretKey = await getOptionalEnvValue("STRIPE_SECRET_KEY");
  if (!secretKey) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Payments are not set up on this deployment (STRIPE_SECRET_KEY).",
    );
  }

  const back = new URL(normalizeAuthRedirect(input.returnTo), input.origin);
  // Paid, the page says the pages are on their way (aiPagesQuery.ts).
  const paid = new URL(back);
  paid.searchParams.set("pages", "paid");
  const response = await fetch(`${STRIPE_API}/checkout/sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      mode: "payment",
      "line_items[0][quantity]": "1",
      "line_items[0][price_data][currency]": "usd",
      "line_items[0][price_data][unit_amount]": String(pack.priceUsd * 100),
      "line_items[0][price_data][product_data][name]": `${pagesText(pack.pages)} for YummySEO's audit AI`,
      client_reference_id: caller.organizationId,
      "metadata[organization_id]": caller.organizationId,
      "metadata[pack_id]": pack.id,
      "metadata[user_id]": caller.userId,
      customer_email: caller.userEmail,
      success_url: paid.href,
      cancel_url: back.href,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    console.error("ai_pages:checkout_failed", {
      status: response.status,
      body: (await response.text()).slice(0, 500),
    });
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Stripe couldn't start the checkout.",
    );
  }
  return checkoutSessionSchema.parse(await response.json()).url;
}

/**
 * Adds the pages of a paid Checkout Session, once per session however often
 * Stripe delivers it. False when the session isn't one of ours (another
 * product on the same Stripe account) or was added before.
 */
async function recordPaidCheckout(session: {
  id: string;
  organizationId: string;
  packId: string;
  amountCents: number;
  currency: string;
}) {
  const pack = findPagePack(session.packId);
  if (!pack) return false;
  return AiPagesRepository.addPurchase({
    checkoutSessionId: session.id,
    organizationId: session.organizationId,
    packId: pack.id,
    pages: pack.pages,
    amountCents: session.amountCents,
    currency: session.currency,
  });
}

export const AiPagesService = {
  getAccount,
  requireBalance,
  reserve,
  end,
  createCheckout,
  recordPaidCheckout,
} as const;
