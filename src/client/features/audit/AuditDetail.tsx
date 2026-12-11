import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { refreshAuditQueries } from "@/client/features/audit/auditQueryCache";
import { Link } from "@tanstack/react-router";
import { WarningIcon, ArrowClockwiseIcon } from "@phosphor-icons/react";
import {
  PageFrame,
  PageHead,
  SectionMessage,
  Spinner,
} from "@/client/components/optic";
import { getAuditSummary, getAuditStatus } from "@/serverFunctions/audit";
import { RunningView } from "@/client/features/audit/RunningView";
import { ResultsView } from "@/client/features/audit/results/ResultsView";
import { useRerunAudit } from "@/client/features/audit/results/useRerunAudit";
import type { AuditResultsData } from "@/client/features/audit/results/types";
import { AuditPromptButton } from "@/client/features/audit/results/AuditPromptButton";
import {
  extractHostname,
  extractPathname,
  formatStartedAt,
} from "@/client/features/audit/shared";
import { AuditStatusLabel, errorText } from "@/client/features/audit/display";
import { SUPPORT_EMAIL } from "@/client/lib/support";
import { AuditStatus } from "@/shared/audit-status";

type AuditTab = "report" | "issues" | "ai-report" | "pages" | "performance";
type StatusData = Awaited<ReturnType<typeof getAuditStatus>>;

export function AuditDetail({
  projectId,
  auditId,
  tab,
  issue,
  onTabChange,
  onIssueChange,
}: {
  projectId: string;
  auditId: string;
  tab: string;
  /** The open issue type, or `page:<url>` for a page. */
  issue: string | undefined;
  /** Switches tab; `issue` opens an issue type or a page on it. */
  onTabChange: (tab: AuditTab, issue?: string) => void;
  onIssueChange: (issue: string | undefined) => void;
}) {
  const statusQuery = useQuery({
    queryKey: ["audit-status", projectId, auditId],
    queryFn: () => getAuditStatus({ data: { projectId, auditId } }),
    refetchInterval: (query) => {
      const data = query.state.data;
      return data?.status === AuditStatus.Running ? 3000 : false;
    },
  });

  const isFailed = statusQuery.data?.status === AuditStatus.Failed;
  const isRunning = statusQuery.data?.status === AuditStatus.Running;
  const isFinished = statusQuery.data !== undefined && !isRunning;

  // When a run ends, everything cached about the audit is out of date. A
  // continued audit has results from before it ran; without this they'd be
  // shown again as fresh.
  const queryClient = useQueryClient();
  const sawRunning = useRef(false);
  useEffect(() => {
    if (isRunning) {
      sawRunning.current = true;
    } else if (isFinished && sawRunning.current) {
      sawRunning.current = false;
      void refreshAuditQueries(queryClient, projectId, auditId);
    }
  }, [isRunning, isFinished, queryClient, projectId, auditId]);

  // Failed audits keep whatever pages were crawled before the failure
  // (persistence is per-batch), so fetch results for them too and show the
  // partial crawl instead of a dead end.
  const resultsQuery = useQuery({
    queryKey: ["audit-results", projectId, auditId],
    queryFn: () => getAuditSummary({ data: { projectId, auditId } }),
    enabled: isFinished,
  });

  const status = statusQuery.data;
  const results = resultsQuery.data;
  const head = (
    <PageHead
      parent={
        <Link
          className="o-crumb-link"
          to="/p/$projectId/audit"
          params={{ projectId }}
        >
          Site Audit
        </Link>
      }
      title={
        status ? (
          siteName(status.startUrl)
        ) : (
          <span className="o-ghost" style={{ width: 160, height: 10 }} />
        )
      }
      meta={
        status ? (
          <>
            <AuditStatusLabel
              status={status.status}
              pages={status.pagesCrawled}
            />
            <span className="o-tnum">{formatStartedAt(status.startedAt)}</span>
          </>
        ) : null
      }
      actions={
        // A continued audit keeps its earlier results cached while it runs.
        results && !isRunning ? (
          <>
            <AuditPromptButton
              projectId={projectId}
              data={results}
              stoppedEarly={isFailed}
            />
            <RerunButton projectId={projectId} data={results} />
          </>
        ) : null
      }
    />
  );

  return (
    <div className="o-area-audit">
      <PageFrame head={head}>
        <Body
          projectId={projectId}
          status={status}
          statusQuery={statusQuery}
          resultsQuery={resultsQuery}
          tab={tab}
          issue={issue}
          onTabChange={onTabChange}
          onIssueChange={onIssueChange}
          isFailed={isFailed}
          isRunning={isRunning}
        />
      </PageFrame>
    </div>
  );
}

function Body({
  projectId,
  status,
  statusQuery,
  resultsQuery,
  tab,
  issue,
  onTabChange,
  onIssueChange,
  isFailed,
  isRunning,
}: {
  projectId: string;
  status: StatusData | undefined;
  statusQuery: {
    isError: boolean;
    error: unknown;
    isFetching: boolean;
    refetch: () => unknown;
  };
  resultsQuery: {
    data: AuditResultsData | undefined;
    isPending: boolean;
    isError: boolean;
    error: unknown;
    isFetching: boolean;
    refetch: () => unknown;
  };
  tab: string;
  issue: string | undefined;
  /** Switches tab; `issue` opens an issue type or a page on it. */
  onTabChange: (tab: AuditTab, issue?: string) => void;
  onIssueChange: (issue: string | undefined) => void;
  isFailed: boolean;
  isRunning: boolean;
}) {
  if (statusQuery.isError) {
    return (
      <LoadError
        title="Couldn't open this audit"
        message={errorText(statusQuery.error, "It may have been deleted.")}
        retrying={statusQuery.isFetching}
        onRetry={() => void statusQuery.refetch()}
      />
    );
  }
  if (!status) return <OpeningPanel label="Opening the audit" />;
  if (isRunning) return <RunningView projectId={projectId} status={status} />;
  if (resultsQuery.isError) {
    return (
      <LoadError
        title="Couldn't load the results"
        message={errorText(
          resultsQuery.error,
          "Something went wrong. Try again in a moment.",
        )}
        retrying={resultsQuery.isFetching}
        onRetry={() => void resultsQuery.refetch()}
      />
    );
  }
  const data = resultsQuery.data;
  if (!data) return <OpeningPanel label="Loading the results" />;

  // A failed audit keeps the pages it crawled before it stopped.
  if (isFailed && data.pageCount === 0) {
    return <FailedEmpty projectId={projectId} data={data} status={status} />;
  }
  return (
    <ResultsView
      projectId={projectId}
      data={data}
      tab={tab}
      issue={issue}
      onTabChange={onTabChange}
      onIssueChange={onIssueChange}
      stoppedEarly={isFailed}
    />
  );
}

/** "yummyseo.com", or "example.com/blog" for an audit started below the root. */
function siteName(startUrl: string) {
  const path = extractPathname(startUrl);
  return extractHostname(startUrl) + (path && path !== "/" ? path : "");
}

function RerunButton({
  projectId,
  data,
}: {
  projectId: string;
  data: AuditResultsData;
}) {
  const rerun = useRerunAudit({
    projectId,
    audit: data.audit,
    renderJavaScript: data.audit.config.renderJavaScript === true,
  });
  return (
    <button
      type="button"
      className="o-btn o-btn-secondary o-sm"
      disabled={rerun.isPending}
      title="Start a new audit with the same settings"
      onClick={() => rerun.mutate()}
    >
      {rerun.isPending ? (
        <Spinner size="xs" />
      ) : (
        <ArrowClockwiseIcon aria-hidden />
      )}
      <span className="o-t">Run again</span>
    </button>
  );
}

function OpeningPanel({ label }: { label: string }) {
  return (
    <section className="o-panel o-thick o-cast" aria-busy>
      <div className="o-load-line" role="status">
        <Spinner />
        <span>{label}</span>
      </div>
    </section>
  );
}

function LoadError({
  title,
  message,
  retrying,
  onRetry,
}: {
  title: string;
  message: string;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <section className="o-panel o-thick o-cast">
      <SectionMessage
        icon={WarningIcon}
        tone="bad"
        title={title}
        actions={
          <button
            type="button"
            className="o-btn o-btn-secondary o-sm"
            disabled={retrying}
            onClick={onRetry}
          >
            {retrying ? (
              <Spinner size="xs" />
            ) : (
              <ArrowClockwiseIcon aria-hidden />
            )}
            Try again
          </button>
        }
      >
        {message}
      </SectionMessage>
    </section>
  );
}

function FailedEmpty({
  projectId,
  data,
  status,
}: {
  projectId: string;
  data: AuditResultsData;
  status: StatusData;
}) {
  return (
    <section className="o-panel o-thick o-cast">
      <SectionMessage
        icon={WarningIcon}
        tone="bad"
        title="This audit stopped before it crawled any pages"
        actions={<RerunButton projectId={projectId} data={data} />}
      >
        Run it again, or email{" "}
        <a className="o-link" href={`mailto:${SUPPORT_EMAIL}`}>
          {SUPPORT_EMAIL}
        </a>{" "}
        if this keeps happening.
        {status.errorCode ? (
          <span className="o-err-code">Code: {status.errorCode}</span>
        ) : null}
      </SectionMessage>
    </section>
  );
}
