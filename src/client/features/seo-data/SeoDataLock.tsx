import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ChartLineUpIcon,
  KeyIcon,
  WalletIcon,
  SparkleIcon,
} from "@phosphor-icons/react";
import { PageFrame, PageHead } from "@/client/components/optic";
import { guideLink } from "@/client/features/help/guides/guideLinks";
import { Note } from "@/client/features/settings/optic/layout";
import {
  dataforseoAccessQueryOptions,
  useSeoDataLock,
} from "@/client/features/seo-data/dataforseoAccessQuery";
import { SEO_DATA_SETTINGS_ROUTE } from "@/shared/dataforseo-access";

/**
 * Who can unlock SEO data here. Behind Every App the key lives on the
 * gateway (no SEO data page), so everyone gets the guide that says how.
 */
function useSeoDataSetup() {
  const data = useQuery(dataforseoAccessQueryOptions()).data;
  return {
    canManage: data?.canManage ?? false,
    onGateway: data ? !data.ownKeysAllowed : false,
  };
}

/**
 * Stands in for a page whose data comes from DataForSEO while the workspace
 * has no key, in the page's own frame. Free pages never see it, and nothing
 * pops up anywhere else. A UX layer only: the server refuses locked calls.
 */
export function DataforseoGate({
  feature,
  description,
  children,
}: {
  feature: string;
  /** What the page does with the data, in a sentence. */
  description: string;
  children: ReactNode;
}) {
  const lock = useSeoDataLock();
  if (lock === "open") return children;
  return (
    <PageFrame head={<PageHead title={feature} />}>
      {lock === "loading" ? null : (
        <SeoDataLockCard feature={feature} description={description} />
      )}
    </PageFrame>
  );
}

const UNLOCKS = [
  {
    icon: WalletIcon,
    title: "Paid to DataForSEO directly",
    body: "Calls are billed to your own DataForSEO account, pay as you go. YummySEO adds nothing.",
  },
  {
    icon: ChartLineUpIcon,
    title: "Every data feature",
    body: "Keyword research, SERPs, domain overview, backlinks, rank checks and local rankings.",
  },
  {
    icon: SparkleIcon,
    title: "AI visibility",
    body: "Prompt research, Prompt Explorer and tracked answers from AI search engines.",
  },
];

function SeoDataLockCard({
  feature,
  description,
}: {
  feature: string;
  description: string;
}) {
  const { canManage, onGateway } = useSeoDataSetup();
  return (
    <section
      className="o-panel o-plan-gate o-thick o-cast"
      aria-labelledby="seo-data-gate-title"
    >
      <div className="o-plan-gate-main">
        <span className="o-plan-gate-ic">
          <KeyIcon aria-hidden />
        </span>
        <h2 id="seo-data-gate-title">Connect DataForSEO to use {feature}</h2>
        <p>{description}</p>
        <p>
          {onGateway
            ? "This data comes from DataForSEO, which your Every App gateway holds. An Every App owner or admin adds it once and every data page unlocks. Pages that don't need it keep working as they are."
            : "This data comes from DataForSEO. Add your DataForSEO API login once and every data page in this workspace unlocks. Pages that don't need it keep working as they are."}
        </p>
        <div className="o-plan-gate-actions">
          {onGateway ? (
            <Link
              className="o-btn o-btn-primary"
              {...guideLink("dataforseo-api-key")}
            >
              How to add DataForSEO
            </Link>
          ) : canManage ? (
            <>
              <Link
                className="o-btn o-btn-primary"
                to={SEO_DATA_SETTINGS_ROUTE}
              >
                Add DataForSEO key
              </Link>
              <Link
                className="o-btn o-btn-secondary"
                {...guideLink("dataforseo-api-key")}
              >
                How to get a key
              </Link>
            </>
          ) : (
            <p>
              Ask the workspace owner to add a DataForSEO key in Settings, SEO
              data.
            </p>
          )}
        </div>
      </div>
      <ul className="o-plan-gate-list">
        {UNLOCKS.map(({ icon: Icon, title, body }) => (
          <li key={title}>
            <Icon aria-hidden />
            <span>
              <b>{title}</b>
              <small>{body}</small>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The lock as one line, for a card or panel inside a page that is otherwise
 * free (the dashboard, a rank tracker, an audit option).
 */
export function SeoDataLockNote({ what }: { what: string }) {
  const { canManage, onGateway } = useSeoDataSetup();
  if (onGateway) {
    return (
      <Note
        tone="info"
        action={
          <Link
            className="o-btn o-btn-secondary o-sm"
            {...guideLink("dataforseo-api-key")}
          >
            How to add DataForSEO
          </Link>
        }
      >
        {what} needs DataForSEO on your Every App gateway.
      </Note>
    );
  }
  return (
    <Note
      tone="info"
      action={
        canManage ? (
          <Link
            className="o-btn o-btn-secondary o-sm"
            to={SEO_DATA_SETTINGS_ROUTE}
          >
            Add DataForSEO key
          </Link>
        ) : null
      }
    >
      {what} needs a DataForSEO key.
      {canManage ? null : " Ask the workspace owner to add one in Settings."}
    </Note>
  );
}
