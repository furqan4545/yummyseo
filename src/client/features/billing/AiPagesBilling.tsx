import { useQuery } from "@tanstack/react-query";
import { ReceiptIcon } from "@phosphor-icons/react";
import {
  DataGrid,
  type GridColumn,
  Panel,
  SectionMessage,
} from "@/client/components/optic";
import { aiPagesQueryOptions } from "@/client/features/billing/aiPagesQuery";
import { PagePacks } from "@/client/features/billing/PagePacks";
import { PurchaseWait } from "@/client/features/billing/PurchaseWait";
import {
  LoadError,
  Section,
  WorkspacePage,
} from "@/client/features/settings/optic/layout";
import type { getAiPagesAccount } from "@/serverFunctions/ai-pages";
import { aiPagesText } from "@/shared/ai-pages";
import { FREE_MONTHLY_CRAWL_PAGES } from "@/shared/audit-limits";
import {
  AI_REPORT_MODEL_IDS,
  AI_REPORT_MODELS,
  PAGE_REVIEW_MODEL,
  aiRunPages,
} from "@/shared/audit-ai-report";

type Purchase = Awaited<
  ReturnType<typeof getAiPagesAccount>
>["purchases"][number];

const PURCHASE_COLUMNS: GridColumn<Purchase>[] = [
  {
    id: "date",
    header: "Date",
    width: "minmax(130px, 1fr)",
    cell: (purchase) => (
      <span className="o-ws-muted">
        {new Date(purchase.createdAt).toLocaleDateString(undefined, {
          day: "numeric",
          month: "short",
          year: "numeric",
        })}
      </span>
    ),
  },
  {
    id: "pages",
    header: "AI pages",
    width: "minmax(120px, 1fr)",
    align: "end",
    cell: (purchase) => (
      <span className="o-ws-strong">
        {purchase.pages.toLocaleString("en-US")}
      </span>
    ),
  },
  {
    id: "amount",
    header: "Paid",
    width: "110px",
    align: "end",
    cell: (purchase) =>
      new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: purchase.currency.toUpperCase(),
      }).format(purchase.amountCents / 100),
  },
];

// What each AI run takes, worked out where the server works it out.
const PRICE_LIST = [
  {
    label: "Each page the AI checks",
    pages: aiRunPages({ kind: "review", model: PAGE_REVIEW_MODEL, pages: 1 }),
  },
  ...AI_REPORT_MODEL_IDS.map((model) => ({
    label: `${AI_REPORT_MODELS[model].label} summary`,
    pages: aiRunPages({ kind: "summary", model }),
  })),
];

/** The AI pages left, the packs that buy more, and what was bought. */
export function AiPagesBillingPage() {
  const query = useQuery(aiPagesQueryOptions());
  const account = query.data;

  return (
    <WorkspacePage
      title="Billing"
      description="AI pages pay for the AI on your audits. Payments run through Stripe."
    >
      {query.isPending ? (
        <BillingSummarySkeleton />
      ) : !account ? (
        <LoadError
          error={query.error}
          fallback="We couldn't load your AI pages right now. Please try again."
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : (
        <>
          <div className="o-ws-pair">
            <Panel className="o-ws-sum" labelledBy="billing-pages-title">
              <h2 className="o-ws-sum-label" id="billing-pages-title">
                AI pages
              </h2>
              <p className="o-ws-sum-value">
                <span className="o-tnum">
                  {account.balance.toLocaleString("en-US")}
                </span>
                <small>left</small>
              </p>
              <PurchaseWait className="o-ws-sum-line o-purchase-wait" />
              <p className="o-ws-sum-line">
                They never expire. Crawling stays free:{" "}
                {FREE_MONTHLY_CRAWL_PAGES.toLocaleString("en-US")} pages a
                month.
              </p>
              <dl className="o-ws-balances">
                {PRICE_LIST.map((item) => (
                  <div key={item.label}>
                    <dt>{item.label}</dt>
                    <dd className="o-tnum">{aiPagesText(item.pages)}</dd>
                  </div>
                ))}
              </dl>
            </Panel>
            <Panel className="o-ws-sum" labelledBy="billing-buy-title">
              <h2 className="o-ws-sum-label" id="billing-buy-title">
                Buy AI analysis
              </h2>
              <p className="o-ws-sum-line">
                One payment, no subscription. A failed AI run gives its pages
                back.
              </p>
              <PagePacks className="o-ws-sum-packs" />
            </Panel>
          </div>

          <Section title="Purchases" flush={account.purchases.length > 0}>
            {account.purchases.length === 0 ? (
              <SectionMessage
                compact
                icon={ReceiptIcon}
                title="No purchases yet"
              >
                Packs you buy show up here.
              </SectionMessage>
            ) : (
              <DataGrid
                label="Purchases"
                columns={PURCHASE_COLUMNS}
                rows={account.purchases}
                getRowId={(purchase) => purchase.checkoutSessionId}
              />
            )}
          </Section>
        </>
      )}
    </WorkspacePage>
  );
}

/** The Plan and Credits panels' shape while the billing account loads. */
export function BillingSummarySkeleton() {
  return (
    <div aria-busy className="o-ws-pair">
      {[0, 1].map((index) => (
        <Panel key={index} className="o-ws-sum">
          <span className="o-ghost" style={{ width: 56 }} />
          <span
            className="o-ghost"
            style={{ width: 160, height: 20, marginTop: 16 }}
          />
          <span className="o-ghost" style={{ width: 220, marginTop: 16 }} />
        </Panel>
      ))}
    </div>
  );
}
