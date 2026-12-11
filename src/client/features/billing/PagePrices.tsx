import { cn } from "cn";
import { sortBy } from "remeda";
import { Btn } from "@/client/components/optic";
import {
  OWNER_BUYS_TEXT,
  usePackCheckout,
} from "@/client/features/billing/PagePacks";
import { useCanManageBilling } from "@/client/features/team/organizationQueries";
import { PAGE_PACKS, aiPagesText } from "@/shared/ai-pages";

type Pack = (typeof PAGE_PACKS)[number];

const perHundred = (pack: Pack) => (pack.priceUsd / pack.pages) * 100;

const usd = (amount: number, cents: boolean) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);

// The pack that costs least a page, marked only when no other pack ties it.
const [cheapest, runnerUp] = sortBy(PAGE_PACKS, perHundred);
const BEST_VALUE =
  cheapest && runnerUp && perHundred(cheapest) < perHundred(runnerUp)
    ? cheapest.id
    : null;

/**
 * The AI page packs as a price table: the price, the AI pages it buys and
 * what 100 of them cost, the pack that costs least a page marked. With
 * `buy`, each row buys its pack through Stripe Checkout; without (a guest),
 * it shows what signing in leads to.
 */
export function PagePrices({
  buy,
  className,
}: {
  buy: boolean;
  className?: string;
}) {
  const canBuy = useCanManageBilling();
  const checkout = usePackCheckout();
  const buying = buy && canBuy;

  return (
    <div className={cn("o-prices", className)}>
      <div className="o-prices-frame">
        <table>
          <caption className="o-sr">AI page packs</caption>
          <thead>
            <tr>
              <th scope="col">Price</th>
              <th scope="col">AI pages</th>
              <th scope="col">Per 100</th>
              {buying ? (
                <th scope="col">
                  <span className="o-sr">Buy</span>
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {PAGE_PACKS.map((pack) => (
              <tr key={pack.id}>
                <th scope="row">{usd(pack.priceUsd, false)}</th>
                <td>
                  <span className="o-prices-pages">
                    {pack.pages.toLocaleString("en-US")}
                    {pack.id === BEST_VALUE ? (
                      <span className="o-badge">Best value</span>
                    ) : null}
                  </span>
                </td>
                <td className="o-prices-rate">{usd(perHundred(pack), true)}</td>
                {buying ? (
                  <td className="o-prices-buy">
                    <Btn
                      size="sm"
                      pending={checkout.pending === pack.id}
                      disabled={checkout.pending !== null}
                      aria-label={`Buy ${aiPagesText(pack.pages)} for ${usd(pack.priceUsd, false)}`}
                      onClick={() => checkout.buy(pack.id)}
                    >
                      Buy
                    </Btn>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="o-prices-note">
        {buy && !canBuy ? OWNER_BUYS_TEXT : "One payment, no subscription."}
      </p>
      {checkout.error ? (
        <p className="o-bad-text o-prices-note" role="alert">
          {checkout.error}
        </p>
      ) : null}
    </div>
  );
}
