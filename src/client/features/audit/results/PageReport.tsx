import { useEffect, useRef } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { CaretRightIcon } from "@phosphor-icons/react";
import { cssVars, fmtInt, Spinner } from "@/client/components/optic";
import { displayPath } from "@/shared/audit-issue-details";
import { PageStateIcon } from "@/client/features/audit/results/pageHealth";
import { HttpCode, SEVERITY_META } from "@/client/features/audit/display";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { getAuditPagesByHealth } from "@/serverFunctions/audit";
import { AUDIT_ISSUE_TYPES, type AuditIssueType } from "@/shared/audit-issues";

const PAGE_SIZE = 50;

/**
 * Every page the audit checked, worst first, each with the issues it has
 * (or none). Pages it found but didn't check are listed with Continue.
 */
export function PageReport({
  projectId,
  auditId,
  canonicalHost,
  onShowPage,
  returnTo = null,
}: {
  projectId: string;
  auditId: string;
  canonicalHost: string;
  onShowPage: (url: string) => void;
  /** The page just closed: its row takes focus again, in view. */
  returnTo?: string | null;
}) {
  const list = useRef<HTMLUListElement>(null);
  const query = useInfiniteQuery({
    queryKey: ["audit-pages-health", projectId, auditId],
    queryFn: ({ pageParam }) =>
      getAuditPagesByHealth({
        data: { projectId, auditId, page: pageParam, pageSize: PAGE_SIZE },
      }),
    initialPageParam: 1,
    getNextPageParam: (last, all) =>
      last.length === PAGE_SIZE ? all.length + 1 : undefined,
  });
  const loaded = query.isSuccess;
  useEffect(() => {
    if (!returnTo || !loaded) return;
    const row = [
      ...(list.current?.querySelectorAll<HTMLButtonElement>("button.o-prow") ??
        []),
    ].find((button) => button.dataset.url === returnTo);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "nearest" });
  }, [returnTo, loaded]);
  if (query.isPending) {
    return (
      <div className="o-load-line" role="status">
        <Spinner />
        <span>Loading pages</span>
      </div>
    );
  }
  if (query.isError) {
    return (
      <p className="o-preport-empty o-bad-text" role="alert">
        {getStandardErrorMessage(query.error, "Couldn't load the pages.")}
      </p>
    );
  }
  const rows = query.data.pages.flat();
  return (
    <>
      {rows.length === 0 ? (
        <p className="o-preport-empty">No pages were checked.</p>
      ) : (
        <ul ref={list} className="o-plist">
          {rows.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                className="o-prow"
                data-url={row.url}
                onClick={() => onShowPage(row.url)}
              >
                <PageStateIcon state={row.health} />
                <span className="o-prow-main">
                  <span className="o-prow-path">
                    {displayPath(row.url, canonicalHost)}
                    {row.statusCode !== 200 || row.fetchClass === "error" ? (
                      <HttpCode
                        code={row.statusCode}
                        failed={row.fetchClass === "error"}
                      />
                    ) : null}
                  </span>
                  <span className="o-prow-title">
                    {row.title?.trim() || "No title"}
                  </span>
                </span>
                <span className="o-prow-issues">
                  {row.issueTypes.length > 0 ? (
                    row.issueTypes.map(({ issueType, count }) => (
                      <IssueChip
                        key={issueType}
                        issueType={issueType}
                        count={count}
                      />
                    ))
                  ) : row.health === "failed" ? (
                    <span className="o-prow-bad">Didn&apos;t load</span>
                  ) : (
                    <span className="o-prow-ok">No issues</span>
                  )}
                </span>
                <CaretRightIcon className="o-prow-go" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.hasNextPage ? (
        <div className="o-preport-more">
          <button
            type="button"
            className="o-btn o-btn-secondary o-sm"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {query.isFetchingNextPage ? <Spinner size="xs" /> : null}
            Show more pages
          </button>
        </div>
      ) : null}
    </>
  );
}

function isIssueType(value: string): value is AuditIssueType {
  return value in AUDIT_ISSUE_TYPES;
}

/** One issue on a page: its name, a dot in its severity's colour, a count. */
function IssueChip({ issueType, count }: { issueType: string; count: number }) {
  const meta = isIssueType(issueType) ? AUDIT_ISSUE_TYPES[issueType] : null;
  return (
    <span
      className="o-ichip"
      style={cssVars({
        "--c": SEVERITY_META[meta?.severity ?? "info"].color,
      })}
    >
      <i className="o-dot" aria-hidden />
      {meta?.title ?? issueType}
      {count > 1 ? <b className="o-tnum">×{fmtInt(count)}</b> : null}
    </span>
  );
}
