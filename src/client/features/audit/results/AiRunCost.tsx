import type { AiScope } from "@/client/features/audit/results/AiPickers";
import { PurchaseWait } from "@/client/features/billing/PurchaseWait";
import { aiPagesText, pagesText } from "@/shared/ai-pages";
import {
  AI_REPORT_MODELS,
  PAGE_REVIEW_MODEL,
  aiPageReviewCostText,
  aiReportCostText,
  aiRunPages,
  type AiReportModelId,
} from "@/shared/audit-ai-report";

/**
 * What the run picked costs and what it sends where: AI pages on hosted,
 * with whether the balance covers them, else the most it can cost on the
 * person's own OpenRouter key. The server checks the balance again.
 */
export function describeAiRun(input: {
  scope: AiScope;
  model: AiReportModelId;
  /** Pages a whole-site run would check; null while unknown. */
  sitePages: number | null;
  hosted: boolean;
  balance: number | null;
}) {
  const pages = input.sitePages ?? 0;
  const site = input.scope === "site";
  const chosen = AI_REPORT_MODELS[input.model];
  const summaryCost = aiReportCostText(input.model, input.hosted);
  const siteCost = aiPageReviewCostText(pages, input.hosted);
  const needed = site
    ? aiRunPages({ kind: "review", model: PAGE_REVIEW_MODEL, pages })
    : aiRunPages({ kind: "summary", model: input.model });
  return {
    summaryCost,
    siteCost,
    cost: site ? siteCost : summaryCost,
    needed,
    short: input.hosted && input.balance !== null && input.balance < needed,
    action: site
      ? `Check ${pagesText(pages)}`
      : `Write ${chosen.label} summary`,
    sends: site
      ? `It sends ${pagesText(pages)} to ${AI_REPORT_MODELS[PAGE_REVIEW_MODEL].name}, a few at a time.`
      : `${chosen.label} sends this audit to ${chosen.name}.`,
  };
}

/**
 * Under a hosted run's buttons: what it takes from the AI pages and what is
 * left, and why a run was refused for want of pages. The packs that buy more
 * sit in the price table beside it.
 */
export function AiPagesStatus({
  scope,
  needed,
  balance,
  outOfPages,
}: {
  scope: AiScope;
  needed: number;
  balance: number | null;
  outOfPages: boolean;
}) {
  return (
    <>
      <p className="o-airun-note o-tnum">
        {scope === "site" ? "This check uses " : "This summary uses "}
        {aiPagesText(needed)}
        {balance === null
          ? null
          : ` · You have ${balance.toLocaleString("en-US")}`}
      </p>
      <PurchaseWait className="o-airun-note o-purchase-wait" />
      {outOfPages ? (
        <p className="o-bad-text o-airun-error" role="alert">
          Not enough AI pages for this run. Buy a pack to run it.
        </p>
      ) : null}
    </>
  );
}
