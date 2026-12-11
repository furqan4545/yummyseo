import type { ReactNode } from "react";
import {
  FileCodeIcon,
  ShieldWarningIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { fmtInt } from "@/client/components/optic";
import type { AuditResultsData } from "@/client/features/audit/results/types";
import { ShopifyCrawlWarning } from "@/client/features/audit/results/ShopifyCrawlWarning";
import { ShopifyRateLimitAlert } from "@/client/features/audit/results/ShopifyRateLimitAlert";
import {
  failedPagesToRetry,
  RetryFailedPages,
} from "@/client/features/audit/results/RetryFailedPages";
import {
  BotProtectionAdvice,
  JavaScriptShellAdvice,
} from "@/client/features/audit/shared";
import { Notice } from "@/client/features/audit/display";
import { SUPPORT_EMAIL } from "@/client/lib/support";
import { AuditStatus } from "@/shared/audit-status";

/* ═══════════════ Notices ═══════════════ */

export function Notices({
  projectId,
  data,
  stoppedEarly,
  canContinue = false,
  crawl,
}: {
  projectId: string;
  data: AuditResultsData;
  stoppedEarly: boolean;
  /** The Continue panel above offers to check the pages it didn't reach. */
  canContinue?: boolean;
  /** Where the audit's kept crawl stands, once read. */
  crawl?: { pending: number; kept: boolean };
}) {
  const { audit, issueGroups } = data;
  const blockedCount = data.fetchClassCounts.blocked;
  const rateLimitedCount = data.fetchClassCounts.rate_limited;
  const unreadCount = data.fetchClassCounts.error;
  const rendered = audit.config.renderJavaScript === true;
  const crawlStopped = issueGroups.some(
    (group) => group.issueType === "crawl-rate-limited",
  );
  const hasShells = issueGroups.some(
    (group) => group.issueType === "javascript-rendering-suspected",
  );
  // Shopify stores get their own notices instead of the generic advice.
  const isShopify = audit.config.sitePlatform === "shopify";
  const shopifyRateLimited = isShopify && rateLimitedCount > 0;
  const shopifyBlocked = isShopify && !shopifyRateLimited && blockedCount > 0;
  const shopifyNotice = shopifyRateLimited || shopifyBlocked;

  const rows: ReactNode[] = [];
  if (stoppedEarly) {
    rows.push(
      <Notice
        key="stopped"
        tone="bad"
        icon={<WarningIcon />}
        title={`This audit stopped early, after ${fmtInt(data.pageCount)} ${data.pageCount === 1 ? "page" : "pages"}`}
      >
        The results cover everything it crawled before it stopped.{" "}
        {canContinue ? "Continue it above" : "Run it again"}, or email{" "}
        <a className="o-link" href={`mailto:${SUPPORT_EMAIL}`}>
          {SUPPORT_EMAIL}
        </a>{" "}
        if this keeps happening.
      </Notice>,
    );
  }
  // Only once the crawl reached every page it found: Continue checks the
  // rest first.
  const retryable = failedPagesToRetry(data);
  if (retryable > 0 && crawl?.pending === 0) {
    rows.push(
      <RetryFailedPages
        key="retry"
        projectId={projectId}
        auditId={audit.id}
        failed={retryable}
        kept={crawl.kept}
      />,
    );
  }
  if (shopifyRateLimited) {
    rows.push(
      <ShopifyRateLimitAlert
        key="shopify-429"
        projectId={projectId}
        audit={audit}
        rateLimitedCount={rateLimitedCount}
      />,
    );
  }
  if (shopifyBlocked) {
    rows.push(
      <ShopifyCrawlWarning key="shopify" projectId={projectId} audit={audit} />,
    );
  }
  if (!shopifyNotice && blockedCount > 0) {
    rows.push(
      <Notice
        key="blocked"
        icon={<ShieldWarningIcon />}
        title={
          audit.status === AuditStatus.Refused && rateLimitedCount === 0
            ? "This site's bot protection blocked our crawler"
            : `Bot protection blocked our crawler on ${fmtInt(blockedCount)} ${blockedCount === 1 ? "page" : "pages"}`
        }
      >
        <BotProtectionAdvice projectId={projectId} rendered={rendered} />
      </Notice>,
    );
  }
  if (!shopifyNotice && (rateLimitedCount > 0 || crawlStopped)) {
    rows.push(
      <Notice
        key="rate"
        icon={<ShieldWarningIcon />}
        title={
          crawlStopped
            ? "The crawl stopped early because of the site's rate limit"
            : `The site rate limited us on ${fmtInt(rateLimitedCount)} ${rateLimitedCount === 1 ? "page" : "pages"}`
        }
      >
        {crawlStopped
          ? "The site kept refusing pages, so some URLs were left unvisited and this report is incomplete. "
          : "Pages that answered 429 Too Many Requests couldn't be audited. "}
        Run it again after the limit resets, or ask the site owner to allow the{" "}
        <code>YummySEO-Audit</code> user agent. Questions? Email{" "}
        <a className="o-link" href={`mailto:${SUPPORT_EMAIL}`}>
          {SUPPORT_EMAIL}
        </a>
        .
      </Notice>,
    );
  }
  if (hasShells) {
    rows.push(
      <Notice
        key="shells"
        icon={<FileCodeIcon />}
        title="Some pages may need JavaScript to show their content"
      >
        <JavaScriptShellAdvice projectId={projectId} rendered={rendered} />
      </Notice>,
    );
  }
  if (rendered && unreadCount > 0) {
    rows.push(
      <Notice
        key="unread"
        icon={<FileCodeIcon />}
        title={`We couldn't read ${fmtInt(unreadCount)} ${unreadCount === 1 ? "page" : "pages"}`}
      >
        To see them, open Crawl data and filter Crawl result by Failed.
      </Notice>,
    );
  }
  if (rows.length === 0) return null;
  return (
    <section
      className="o-panel o-thick o-cast o-notices"
      aria-labelledby="audit-notes-title"
    >
      <h2 id="audit-notes-title" className="o-sr">
        Notes on this report
      </h2>
      {rows}
    </section>
  );
}
