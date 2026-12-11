import { useMemo } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { sort } from "remeda";
import {
  CRAWL_STOP_ISSUE_TYPES,
  ISSUE_SEVERITY_ORDER,
  type IssueSeverity,
} from "@/shared/audit-issues";
import { resolveIssueSeverity } from "@/shared/audit-issue-details";
import { getAuditIssues } from "@/serverFunctions/audit";
import { AUDIT_ROWS_MAX_PAGE_SIZE } from "@/types/schemas/audit";
import type { AuditIssueRow } from "@/client/features/audit/results/types";

export type AuditRef = { projectId: string; auditId: string };

const ISSUE_PAGE_SIZE = 50;

/** The pages one issue type affects, 50 at a time. */
export function useIssuePages(ref: AuditRef, issueType: string | null) {
  return useInfiniteQuery({
    queryKey: ["audit-issues", ref, issueType, "paged"],
    enabled: issueType != null,
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      getAuditIssues({
        data: {
          ...ref,
          issueType: issueType ?? undefined,
          page: pageParam,
          pageSize: ISSUE_PAGE_SIZE,
        },
      }),
    getNextPageParam: (lastPage, pages) =>
      lastPage.length < ISSUE_PAGE_SIZE ? undefined : pages.length + 1,
  });
}

/** Above this many issues, grouping by page in the browser costs too much. */
const MAX_GROUPED_ISSUES = 10_000;

/**
 * Every issue of the audit, for grouping by page. The server has no per-page
 * issue query, so this pages through all of them (a few requests at most).
 */
function useAllIssues(ref: AuditRef, issueCount: number, enabled: boolean) {
  return useQuery({
    queryKey: ["audit-issues", ref, "all"],
    enabled: enabled && issueCount > 0 && issueCount <= MAX_GROUPED_ISSUES,
    staleTime: Infinity,
    queryFn: async () => {
      const rows: AuditIssueRow[] = [];
      for (let page = 1; ; page += 1) {
        const batch = await getAuditIssues({
          data: { ...ref, page, pageSize: AUDIT_ROWS_MAX_PAGE_SIZE },
        });
        rows.push(...batch);
        if (batch.length < AUDIT_ROWS_MAX_PAGE_SIZE) return rows;
      }
    },
  });
}

/** The rows of one issue type, up to `limit` (every row by default). */
export async function fetchIssueRows(
  ref: AuditRef,
  issueType: string,
  limit = Infinity,
) {
  const pageSize = Math.min(limit, AUDIT_ROWS_MAX_PAGE_SIZE);
  const rows: AuditIssueRow[] = [];
  for (let page = 1; rows.length < limit; page += 1) {
    const batch = await getAuditIssues({
      data: { ...ref, issueType, page, pageSize },
    });
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows.slice(0, limit);
}

export type PageIssues = {
  url: string;
  issues: AuditIssueRow[];
  counts: Record<IssueSeverity, number>;
};

/**
 * Pages with issues, the ones with the most serious problems first. A crawl
 * stop is stored on the start URL but is about the crawl, not that page.
 */
function groupByPage(rows: AuditIssueRow[]): PageIssues[] {
  const pages = new Map<string, PageIssues>();
  for (const row of rows) {
    if (CRAWL_STOP_ISSUE_TYPES.some((type) => type === row.issueType)) continue;
    let page = pages.get(row.pageUrl);
    if (!page) {
      page = {
        url: row.pageUrl,
        issues: [],
        counts: { critical: 0, warning: 0, info: 0 },
      };
      pages.set(row.pageUrl, page);
    }
    page.issues.push(row);
    page.counts[resolveIssueSeverity(row)] += 1;
  }
  for (const page of pages.values()) {
    page.issues = sort(
      page.issues,
      (a, b) =>
        ISSUE_SEVERITY_ORDER[resolveIssueSeverity(a)] -
        ISSUE_SEVERITY_ORDER[resolveIssueSeverity(b)],
    );
  }
  return sort(
    [...pages.values()],
    (a, b) =>
      b.counts.critical - a.counts.critical ||
      b.counts.warning - a.counts.warning ||
      b.issues.length - a.issues.length ||
      a.url.localeCompare(b.url),
  );
}

/** Every issue grouped by page; `tooMany` when the audit is too big for that. */
export function usePagesWithIssues(auditRef: AuditRef, issueCount: number) {
  const query = useAllIssues(auditRef, issueCount, true);
  const pages = useMemo(
    () => (query.data ? groupByPage(query.data) : null),
    [query.data],
  );
  return { query, pages, tooMany: issueCount > MAX_GROUPED_ISSUES };
}

/** Issues per page URL, for the pages table, when the audit is small enough. */
export function useIssueCountsByPage(auditRef: AuditRef, issueCount: number) {
  const { pages } = usePagesWithIssues(auditRef, issueCount);
  return useMemo(
    () =>
      pages ? new Map(pages.map((page) => [page.url, page.counts])) : null,
    [pages],
  );
}
