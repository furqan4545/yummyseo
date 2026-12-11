import { useState } from "react";
import { Btn } from "@/client/components/optic";
import { rememberCheckoutStart } from "@/client/features/billing/aiPagesQuery";
import { useCanManageBilling } from "@/client/features/team/organizationQueries";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { useRedirectPending } from "@/client/lib/useRedirectPending";
import { createAiPagesCheckout } from "@/serverFunctions/ai-pages";
import { PAGE_PACKS, aiPagesText, type PagePackId } from "@/shared/ai-pages";

/**
 * Buying a pack: straight to Stripe Checkout, which sends the buyer back to
 * the page they bought from; the pages land a moment later, when Stripe
 * confirms the payment. `pending` is the pack on its way to Stripe, and
 * clears if the buyer comes Back without paying.
 */
export function usePackCheckout() {
  const [pending, setPending] = useRedirectPending<PagePackId | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function buy(packId: PagePackId) {
    setError(null);
    setPending(packId);
    try {
      const url = await createAiPagesCheckout({
        data: {
          packId,
          returnTo: `${window.location.pathname}${window.location.search}`,
        },
      });
      rememberCheckoutStart();
      // The button stays pending while the browser leaves for Stripe.
      window.location.assign(url);
    } catch (err) {
      setError(
        getStandardErrorMessage(
          err,
          "We couldn't open the checkout. Try again in a moment.",
        ),
      );
      setPending(null);
    }
  }

  return { pending, error, buy: (packId: PagePackId) => void buy(packId) };
}

/** Said in place of the packs to a member who can't buy them. */
export const OWNER_BUYS_TEXT =
  "Only the organization owner can buy AI analysis. Ask them if you need more.";

/** The three AI page packs, each a button straight to Stripe Checkout. */
export function PagePacks({ className }: { className?: string }) {
  const canBuy = useCanManageBilling();
  const checkout = usePackCheckout();

  if (!canBuy) return <p className={className}>{OWNER_BUYS_TEXT}</p>;

  return (
    <div className={className}>
      <div className="o-packs" role="group" aria-label="Buy AI analysis">
        {PAGE_PACKS.map((pack) => (
          <Btn
            key={pack.id}
            pending={checkout.pending === pack.id}
            disabled={checkout.pending !== null}
            onClick={() => checkout.buy(pack.id)}
          >
            {aiPagesText(pack.pages)}
            <span className="o-packs-price">${pack.priceUsd}</span>
          </Btn>
        ))}
      </div>
      {checkout.error ? (
        <p className="o-bad-text o-packs-error" role="alert">
          {checkout.error}
        </p>
      ) : null}
    </div>
  );
}
