import { useQuery } from "@tanstack/react-query";
import { fmtInt } from "@/client/components/optic";
import { getAuditCapabilities, getCrawlQuota } from "@/serverFunctions/audit";
import { parseDbTimestamp } from "@/client/lib/db-timestamp";
import { formatCrawlQuotaReset } from "@/shared/audit-limits";

export function extractPathname(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

export function extractHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export function formatStartedAt(dateStr: string): string {
  return parseDbTimestamp(dateStr).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Whether this deployment can render JavaScript in site audits. */
export function useAuditCapabilities(projectId: string) {
  return useQuery({
    queryKey: ["audit-capabilities", projectId],
    queryFn: () => getAuditCapabilities({ data: { projectId } }),
  });
}

export type CrawlQuota = NonNullable<Awaited<ReturnType<typeof getCrawlQuota>>>;

/**
 * The organization's free pages this month; data is null on a plan without
 * a monthly quota. Refreshed with the audit queries when a run starts or ends.
 */
export function useCrawlQuota(projectId: string) {
  return useQuery({
    queryKey: ["crawl-quota", projectId],
    queryFn: () => getCrawlQuota({ data: { projectId } }),
  });
}

/** "61 of 300 free pages used this month · resets January 1" */
export function crawlQuotaText(quota: CrawlQuota) {
  const resets = formatCrawlQuotaReset(new Date(quota.resetsAt));
  const used = `${fmtInt(quota.used)} of ${fmtInt(quota.limit)} free pages used this month`;
  if (quota.remaining > 0) return `${used} · resets ${resets}`;
  // A running audit holds its whole page limit until it ends.
  if (quota.used < quota.limit) {
    return `${used}. Running audits hold the rest until they finish · resets ${resets}`;
  }
  return `You've used all ${fmtInt(quota.limit)} free pages this month. They reset ${resets}.`;
}

/** Free desktop crawlers that can do what this audit couldn't. */
function DesktopCrawlers() {
  return (
    <>
      <a
        href="https://github.com/PhialsBasement/LibreCrawl"
        target="_blank"
        rel="noreferrer"
      >
        LibreCrawl
      </a>{" "}
      or{" "}
      <a
        href="https://www.screamingfrog.co.uk/seo-spider/"
        target="_blank"
        rel="noreferrer"
      >
        Screaming Frog
      </a>
    </>
  );
}

/** What to do when a site's bot protection blocked the crawler. */
export function BotProtectionAdvice({
  projectId,
  rendered,
}: {
  projectId: string;
  /** Whether this audit already rendered JavaScript. */
  rendered: boolean;
}) {
  const canRender =
    useAuditCapabilities(projectId).data?.canRenderJavaScript === true;

  if (!rendered && canRender) {
    return (
      <>
        Turn on Render JavaScript and run the audit again. To avoid the extra
        cost, use a free desktop crawler like <DesktopCrawlers />.
      </>
    );
  }
  return (
    <>
      {rendered ? "Rendering couldn’t get past it. " : null}
      Try a free desktop crawler like <DesktopCrawlers />.
    </>
  );
}

/**
 * What to do about pages that look like they need JavaScript to show their
 * content. Render JavaScript is offered only where this deployment and plan
 * can render (useAuditCapabilities).
 */
export function JavaScriptShellAdvice({
  projectId,
  rendered,
}: {
  projectId: string;
  /** Whether this audit already rendered JavaScript. */
  rendered: boolean;
}) {
  const canRender =
    useAuditCapabilities(projectId).data?.canRenderJavaScript === true;

  if (rendered) {
    return (
      <>They were still loading after rendering, so we couldn’t check them.</>
    );
  }
  if (canRender) {
    return (
      <>Turn on Render JavaScript and run the audit again to check them.</>
    );
  }
  return (
    <>
      We checked them as their HTML arrived, before any JavaScript ran. A free
      desktop crawler like <DesktopCrawlers /> can render them.
    </>
  );
}
