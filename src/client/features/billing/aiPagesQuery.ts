import { queryOptions } from "@tanstack/react-query";
import { queryClient } from "@/client/tanstack-db";
import { isHostedClientAuthMode } from "@/lib/auth-mode";

// When this tab last left for Stripe Checkout. Stripe sends the buyer back
// a moment before its webhook adds the pages, so the balance is read again
// every few seconds until the purchase shows or the wait runs out.
const CHECKOUT_STARTED_KEY = "yummyseo:ai-pages-checkout";
const CHECKOUT_WAIT_MS = 2 * 60_000;
const CHECKOUT_POLL_MS = 3_000;
// Stripe's success URL carries `pages=paid`; its cancel URL doesn't
// (AiPagesService.ts).
const CHECKOUT_PAID_PARAM = "pages";

/** Notes that this tab is leaving for Stripe Checkout. */
export function rememberCheckoutStart() {
  sessionStorage.setItem(CHECKOUT_STARTED_KEY, new Date().toISOString());
}

/** When this tab left for a checkout it is still waiting on, or null. */
export function checkoutStartedAt() {
  if (typeof sessionStorage === "undefined") return null;
  return sessionStorage.getItem(CHECKOUT_STARTED_KEY);
}

/**
 * Called once, before the router starts (it would drop the parameter): back
 * from Stripe having paid, the wait for the pages goes on and the parameter
 * leaves the URL; back without paying, there is nothing to wait for.
 */
export function captureCheckoutReturn() {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get(CHECKOUT_PAID_PARAM) === "paid") {
      url.searchParams.delete(CHECKOUT_PAID_PARAM);
      window.history.replaceState(window.history.state, "", url.href);
    } else {
      sessionStorage.removeItem(CHECKOUT_STARTED_KEY);
    }
  } catch {
    // Storage off: there is no wait to keep or end.
  }
}

/** Whether a checkout left at `started` still waits for its pages. */
export function checkoutPending(
  started: string | null,
  newestPurchaseAt: string | undefined,
) {
  if (!started) return false;
  const landed = newestPurchaseAt !== undefined && newestPurchaseAt > started;
  return !landed && Date.parse(started) >= Date.now() - CHECKOUT_WAIT_MS;
}

function waitingForPurchase(newestPurchaseAt: string | undefined) {
  const started = checkoutStartedAt();
  if (!started) return false;
  if (checkoutPending(started, newestPurchaseAt)) return true;
  sessionStorage.removeItem(CHECKOUT_STARTED_KEY);
  return false;
}

/**
 * The organization's AI pages and its purchases. The AI offer and the
 * billing page read this one query.
 */
export const aiPagesQueryOptions = () =>
  queryOptions({
    queryKey: ["billing", "ai-pages"],
    // Imported when the query runs, so the server function's middleware
    // stays out of every module that renders a balance.
    queryFn: async () => {
      const { getAiPagesAccount } = await import("@/serverFunctions/ai-pages");
      return getAiPagesAccount();
    },
    staleTime: 30_000,
    refetchInterval: (query) =>
      waitingForPurchase(query.state.data?.purchases[0]?.createdAt)
        ? CHECKOUT_POLL_MS
        : false,
  });

/** Starts loading the AI pages without waiting for them. Hosted only. */
export function prefetchAiPages() {
  if (!isHostedClientAuthMode()) return;
  void queryClient.prefetchQuery(aiPagesQueryOptions());
}

/** Reads the balance again, after a run that spent pages or gave them back. */
export function refreshAiPages() {
  void queryClient.invalidateQueries({
    queryKey: aiPagesQueryOptions().queryKey,
  });
}
