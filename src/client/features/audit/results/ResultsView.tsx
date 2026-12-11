import { useId, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fmtInt, Seg } from "@/client/components/optic";
import {
  exportIssues,
  exportPages,
  exportPerformance,
} from "@/client/features/audit/results/export";
import type { AuditResultsData } from "@/client/features/audit/results/types";
import { toIssueGroups } from "@/shared/audit-issue-details";
import {
  IssuesView,
  PAGE_PREFIX,
} from "@/client/features/audit/results/IssuesView";
import { Notices } from "@/client/features/audit/results/Notices";
import { Overview } from "@/client/features/audit/results/Overview";
import { PagesTable } from "@/client/features/audit/results/PagesTable";
import { PerformanceTable } from "@/client/features/audit/results/PerformanceTable";
import { AuditExportMenu } from "@/client/features/audit/display";
import {
  ContinueCrawl,
  useContinueLimit,
} from "@/client/features/audit/results/ContinueCrawl";
import { failedPagesToRetry } from "@/client/features/audit/results/RetryFailedPages";
import { AiOffer } from "@/client/features/audit/results/AiOffer";
import { PageReport } from "@/client/features/audit/results/PageReport";
import { PageView } from "@/client/features/audit/results/PageDetail";
import { getAuditUncrawled } from "@/serverFunctions/audit";
import { useHostedPlanGate } from "@/client/features/billing/HostedPlanGate";
import { AiReportView } from "@/client/features/audit/results/AiReportView";
import { AuditStatus } from "@/shared/audit-status";

type ResultsTab = "report" | "issues" | "ai-report" | "pages" | "performance";

/**
 * A finished audit: every page it found by state, a way to continue an audit
 * that stopped at its page limit, anything else that limits the report, then
 * the evidence in four views and an AI report that reads it.
 */
export function ResultsView({
  projectId,
  data,
  tab,
  issue,
  onTabChange,
  onIssueChange,
  stoppedEarly,
}: {
  projectId: string;
  data: AuditResultsData;
  tab: string;
  issue: string | undefined;
  onTabChange: (tab: ResultsTab, issue?: string) => void;
  onIssueChange: (issue: string | undefined) => void;
  /** The audit failed part way; the results cover what it crawled. */
  stoppedEarly: boolean;
}) {
  const { audit, lighthouse } = data;
  const auditRef = useMemo(
    () => ({ projectId, auditId: audit.id }),
    [projectId, audit.id],
  );
  // Stopping at the page limit is about the report, not the site: it shows
  // as the page counts and the Continue panel, not as a site issue.
  const siteIssueGroups = useMemo(
    () =>
      data.issueGroups.filter(
        (group) => group.issueType !== "crawl-page-limit",
      ),
    [data.issueGroups],
  );
  const groups = useMemo(
    () => toIssueGroups(siteIssueGroups),
    [siteIssueGroups],
  );
  const issueCount = siteIssueGroups.reduce(
    (sum, group) => sum + group.count,
    0,
  );
  // Pages found but not checked: by an audit that stopped at its page
  // limit, or by one that failed part way and kept its crawl. The same read
  // says whether pages that didn't load can be retried.
  const uncrawled = useQuery({
    queryKey: ["audit-uncrawled", projectId, audit.id],
    queryFn: () =>
      getAuditUncrawled({ data: { projectId, auditId: audit.id } }),
    enabled:
      data.pageLimit != null || stoppedEarly || failedPagesToRetry(data) > 0,
  });
  const continuable = uncrawled.data?.continuable;
  const notChecked = continuable
    ? (uncrawled.data?.pending ?? 0)
    : (data.pageLimit?.urlsNotCrawled ?? 0);
  const plan = useHostedPlanGate();
  const { planMax, crawlQuota } = useContinueLimit(
    projectId,
    plan,
    data.pageCount,
  );
  const canContinue =
    continuable === true &&
    notChecked > 0 &&
    plan !== "loading" &&
    data.pageCount < planMax;
  const hasPerformance = lighthouse.length > 0;
  // The AI report reads a finished crawl: a completed audit, or a failed one
  // that kept its pages. The server checks the same.
  const canReport =
    (audit.status === AuditStatus.Completed ||
      audit.status === AuditStatus.Failed) &&
    data.pageCount > 0;
  const activeTab: ResultsTab =
    tab === "issues" ||
    tab === "pages" ||
    (tab === "ai-report" && canReport) ||
    (tab === "performance" && hasPerformance)
      ? tab
      : "report";

  // A page opens in place on the Pages tab: its facts and every issue on it.
  const openPage =
    activeTab === "report" && issue?.startsWith(PAGE_PREFIX)
      ? issue.slice(PAGE_PREFIX.length)
      : null;
  // The page last opened: back on the list, its row takes focus again.
  const [returnTo, setReturnTo] = useState<string | null>(null);
  const showPage = (url: string) => {
    setReturnTo(url);
    onTabChange("report", PAGE_PREFIX + url);
  };
  const panelId = useId();

  return (
    <>
      <Overview data={data} notChecked={notChecked} />
      {notChecked > 0 && (data.pageLimit || continuable) ? (
        <ContinueCrawl
          projectId={projectId}
          audit={audit}
          pagesChecked={data.pageCount}
          notChecked={notChecked}
          stoppedEarly={stoppedEarly}
          continuable={continuable}
          plan={plan}
          planMax={planMax}
          crawlQuota={crawlQuota}
          uncheckedUrls={continuable ? (uncrawled.data?.urls ?? []) : []}
          canonicalHost={data.canonicalHost}
        />
      ) : null}
      <Notices
        projectId={projectId}
        data={data}
        stoppedEarly={stoppedEarly}
        canContinue={canContinue}
        crawl={uncrawled.data}
      />
      {/* Once the audit is done: offer the AI analysis, never run it. It
          stays above the tabs on every tab, so switching tabs never moves
          the tab bar. */}
      {canReport ? (
        <AiOffer
          projectId={projectId}
          data={data}
          stoppedEarly={stoppedEarly}
          // The same card on every tab, button included, so its height
          // never changes.
          onView={() => onTabChange("ai-report")}
        />
      ) : null}
      <section
        className="o-panel o-results o-thick o-cast o-report"
        aria-labelledby={`${panelId}-title`}
      >
        <h2 id={`${panelId}-title`} className="o-sr">
          Results
        </h2>
        <header className="o-res-head">
          <Seg
            label="Results"
            value={activeTab}
            panelId={panelId}
            onChange={(next) => {
              setReturnTo(null);
              onTabChange(next);
            }}
            // The counts live in the overview above; the tabs only name
            // what each view shows.
            options={[
              { value: "report", label: "Pages" },
              { value: "issues", label: "Issues" },
              ...(canReport
                ? [{ value: "ai-report" as const, label: "AI report" }]
                : []),
              { value: "pages", label: "Crawl data" },
              ...(hasPerformance
                ? [{ value: "performance" as const, label: "Speed" }]
                : []),
            ]}
          />
          <span className="o-grow" />
          {/* The report has nothing of its own to export. */}
          {activeTab === "ai-report" ? null : (
            <ResultsExport
              tab={activeTab}
              data={data}
              issueCount={issueCount}
              onExport={(format) => {
                if (activeTab === "performance")
                  exportPerformance(lighthouse, format);
                else if (activeTab === "issues") exportIssues(auditRef, format);
                else exportPages(auditRef, format);
              }}
            />
          )}
        </header>
        <div
          role="tabpanel"
          id={panelId}
          aria-labelledby={`${panelId}-${activeTab}`}
          className="o-results-panel"
        >
          {openPage ? (
            <PageView
              auditRef={auditRef}
              groups={groups}
              issueCount={issueCount}
              pageCount={data.pageCount}
              canonicalHost={data.canonicalHost}
              url={openPage}
              onBack={() => onIssueChange(undefined)}
              onShowIssue={(issueType) => onTabChange("issues", issueType)}
            />
          ) : activeTab === "report" ? (
            <PageReport
              projectId={projectId}
              auditId={audit.id}
              canonicalHost={data.canonicalHost}
              onShowPage={showPage}
              returnTo={returnTo}
            />
          ) : activeTab === "issues" ? (
            <IssuesView
              auditRef={auditRef}
              groups={groups}
              pageCount={data.pageCount}
              canonicalHost={data.canonicalHost}
              current={issue}
              onCurrentChange={onIssueChange}
              onShowPage={showPage}
            />
          ) : activeTab === "ai-report" ? (
            <AiReportView
              projectId={projectId}
              data={data}
              onShowIssue={(issueType) => onTabChange("issues", issueType)}
              onShowPage={showPage}
              onShowAllPages={() => onTabChange("report")}
            />
          ) : activeTab === "pages" ? (
            <PagesTable
              auditRef={auditRef}
              canonicalHost={data.canonicalHost}
              totalCount={data.pageCount}
              issueCount={issueCount}
              onShowPage={showPage}
            />
          ) : (
            <PerformanceTable
              auditId={audit.id}
              projectId={projectId}
              lighthouse={lighthouse}
              canonicalHost={data.canonicalHost}
            />
          )}
        </div>
      </section>
    </>
  );
}

function ResultsExport({
  tab,
  data,
  issueCount,
  onExport,
}: {
  tab: Exclude<ResultsTab, "ai-report">;
  data: AuditResultsData;
  /** Site issues only: the page-limit stop is not one. */
  issueCount: number;
  onExport: (format: "csv" | "json" | "sheets") => void;
}) {
  const label =
    tab === "issues"
      ? `All ${fmtInt(issueCount)} issues`
      : tab === "performance"
        ? `${fmtInt(data.lighthouse.length)} speed checks`
        : `All ${fmtInt(data.pageCount)} pages`;
  const empty =
    tab === "issues"
      ? issueCount === 0
      : tab === "performance"
        ? data.lighthouse.length === 0
        : data.pageCount === 0;
  return (
    <AuditExportMenu
      disabled={empty}
      scopes={[{ id: tab, label, actions: ["sheets", "csv", "json"] }]}
      onExport={(format) => onExport(format)}
    />
  );
}
