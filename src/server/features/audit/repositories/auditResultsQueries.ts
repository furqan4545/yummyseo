/**
 * Reads behind the audit results page and the MCP audit tools. An audit can hold 10,000 pages and
 * tens of thousands of issues, so nothing here loads every row: the summary
 * is aggregates, and pages and issues come one page at a time.
 * Lives beside AuditRepository (like auditSummaryQueries) to keep that file
 * under the file-size limit.
 */
import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  gte,
  inArray,
  isNull,
  lt,
  lte,
  or,
  sql,
  type AnyColumn,
  type SQL,
} from "drizzle-orm";
import { countBy } from "remeda";
import { db } from "@/db";
import { auditIssues, auditLighthouseResults, auditPages } from "@/db/schema";
import type { z } from "zod";
import type { getAuditPagesSchema } from "@/types/schemas/audit";

type AuditPagesParams = Omit<
  z.output<typeof getAuditPagesSchema>,
  "projectId" | "auditId"
> & {
  /** MCP filters: an exact status code, and a URL-only substring. */
  statusCode?: number;
  urlContains?: string;
};

// Enough pages to tell which host most of the site lives on.
const HOST_SAMPLE_SIZE = 1_000;

/** Issue counts per type and stored severity. */
export function getAuditIssueGroups(auditId: string) {
  return db
    .select({
      issueType: auditIssues.issueType,
      severity: auditIssues.severity,
      count: count(),
    })
    .from(auditIssues)
    .where(eq(auditIssues.auditId, auditId))
    .groupBy(auditIssues.issueType, auditIssues.severity);
}

/** At most 20 rows (10 sampled pages, mobile + desktop). */
export function listAuditLighthouseResults(auditId: string) {
  return db
    .select({
      ...getTableColumns(auditLighthouseResults),
      pageUrl: auditPages.url,
    })
    .from(auditLighthouseResults)
    .leftJoin(auditPages, eq(auditPages.id, auditLighthouseResults.pageId))
    .where(eq(auditLighthouseResults.auditId, auditId));
}

/**
 * A page's state as a rank, worst first: 0 critical, 1 didn't load, 2
 * warning, 3 notice, 4 no problems. Aggregates over audit_pages LEFT JOIN
 * audit_issues grouped by page; the inner CASE has no ELSE, so an issue-free
 * page's null join row stays out of min(). A page that didn't load gets no
 * page issues, so its fetch class marks it instead of "no problems".
 */
const WORST_SEVERITY = sql`min(case ${auditIssues.severity}
  when 'critical' then 0 when 'warning' then 2 when 'info' then 3 end)`;
const PAGE_RANK = sql<number>`case
  when ${WORST_SEVERITY} = 0 then 0
  when ${auditPages.fetchClass} = 'error' then 1
  else coalesce(${WORST_SEVERITY}, 4) end`;

export type PageHealth = "critical" | "failed" | "warning" | "notice" | "good";
const HEALTH_BY_RANK: PageHealth[] = [
  "critical",
  "failed",
  "warning",
  "notice",
  "good",
];
const toHealth = (rank: number): PageHealth =>
  HEALTH_BY_RANK[Number(rank)] ?? "good";

function pagesWithRank(auditId: string) {
  return (
    db
      .select({ id: auditPages.id, rank: PAGE_RANK.as("rank") })
      .from(auditPages)
      .leftJoin(auditIssues, eq(auditIssues.pageId, auditPages.id))
      .where(eq(auditPages.auditId, auditId))
      // Grouped by the primary key, so its other columns can be read.
      .groupBy(auditPages.id)
      .as("page_health")
  );
}

/** How many crawled pages are in each health state. */
async function countPagesByHealth(auditId: string) {
  const perPage = pagesWithRank(auditId);
  const rows = await db
    .select({ rank: perPage.rank, count: count() })
    .from(perPage)
    .groupBy(sql`${perPage.rank}`);
  const counts: Record<PageHealth, number> = {
    critical: 0,
    failed: 0,
    warning: 0,
    notice: 0,
    good: 0,
  };
  for (const row of rows) counts[toHealth(row.rank)] += row.count;
  return counts;
}

export async function getAuditResultsSummary(auditId: string) {
  const [issueGroups, fetchClassRows, lighthouse, okPageUrls, pageHealth] =
    await Promise.all([
      getAuditIssueGroups(auditId),
      db
        .select({
          fetchClass: auditPages.fetchClass,
          count: count(),
          totalResponseMs:
            sql<number>`coalesce(sum(${auditPages.responseTimeMs}), 0)`.mapWith(
              Number,
            ),
        })
        .from(auditPages)
        .where(eq(auditPages.auditId, auditId))
        .groupBy(auditPages.fetchClass),
      listAuditLighthouseResults(auditId),
      db
        .select({ url: auditPages.url })
        .from(auditPages)
        .where(
          and(
            eq(auditPages.auditId, auditId),
            gte(auditPages.statusCode, 200),
            lt(auditPages.statusCode, 300),
          ),
        )
        .limit(HOST_SAMPLE_SIZE),
      countPagesByHealth(auditId),
    ]);

  return { issueGroups, fetchClassRows, lighthouse, okPageUrls, pageHealth };
}

/** The details the crawl stored when it stopped at its page limit, if it did. */
export async function getPageLimitDetails(auditId: string) {
  const [row] = await db
    .select({ detailsJson: auditIssues.detailsJson })
    .from(auditIssues)
    .where(
      and(
        eq(auditIssues.auditId, auditId),
        eq(auditIssues.issueType, "crawl-page-limit"),
      ),
    )
    .limit(1);
  return row?.detailsJson ?? null;
}

/**
 * One page of the report's page list: crawled pages worst first, each with
 * its issue types. `health` "issues" keeps every page that isn't fine,
 * including pages that didn't load.
 */
export async function listAuditPagesByHealth(
  auditId: string,
  params: { page: number; pageSize: number },
) {
  const rows = await db
    .select({
      id: auditPages.id,
      url: auditPages.url,
      title: auditPages.title,
      statusCode: auditPages.statusCode,
      fetchClass: auditPages.fetchClass,
      rank: PAGE_RANK,
    })
    .from(auditPages)
    .leftJoin(auditIssues, eq(auditIssues.pageId, auditPages.id))
    .where(eq(auditPages.auditId, auditId))
    // Grouped by the primary key, so its other columns can be selected.
    .groupBy(auditPages.id)
    .orderBy(PAGE_RANK, asc(auditPages.url))
    .limit(params.pageSize)
    .offset((params.page - 1) * params.pageSize);
  const issues =
    rows.length === 0
      ? []
      : await db
          .select({
            pageId: auditIssues.pageId,
            issueType: auditIssues.issueType,
          })
          .from(auditIssues)
          .where(
            and(
              eq(auditIssues.auditId, auditId),
              inArray(
                auditIssues.pageId,
                rows.map((row) => row.id),
              ),
            ),
          );
  return rows.map(({ rank, ...row }) => ({
    ...row,
    health: toHealth(rank),
    // One entry per issue type, with how many times the page has it.
    issueTypes: Object.entries(
      countBy(
        issues.filter((issue) => issue.pageId === row.id),
        (issue) => issue.issueType,
      ),
    ).map(([issueType, n]) => ({ issueType, count: n })),
  }));
}

/**
 * The worst pages that have problems, for the visual report: each with its
 * full title and description and every issue on it with its details.
 * `limit` stays under D1's 100 bound parameters for the issue lookup.
 */
export async function listProblemPages(auditId: string, limit: number) {
  const rows = await db
    .select({
      id: auditPages.id,
      url: auditPages.url,
      title: auditPages.title,
      metaDescription: auditPages.metaDescription,
      statusCode: auditPages.statusCode,
      fetchClass: auditPages.fetchClass,
      rank: PAGE_RANK,
    })
    .from(auditPages)
    .leftJoin(auditIssues, eq(auditIssues.pageId, auditPages.id))
    .where(eq(auditPages.auditId, auditId))
    // Grouped by the primary key, so its other columns can be selected.
    .groupBy(auditPages.id)
    .orderBy(PAGE_RANK, asc(auditPages.url))
    .limit(limit);
  const problems = rows.filter((row) => toHealth(row.rank) !== "good");
  const issues =
    problems.length === 0
      ? []
      : await db
          .select({
            pageId: auditIssues.pageId,
            issueType: auditIssues.issueType,
            severity: auditIssues.severity,
            detailsJson: auditIssues.detailsJson,
          })
          .from(auditIssues)
          .where(
            and(
              eq(auditIssues.auditId, auditId),
              inArray(
                auditIssues.pageId,
                problems.map((row) => row.id),
              ),
            ),
          );
  return problems.map(({ rank, id, ...row }) => ({
    ...row,
    health: toHealth(rank),
    issues: issues
      .filter((issue) => issue.pageId === id)
      .map(({ pageId: _pageId, ...issue }) => issue),
  }));
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function containsText(column: AnyColumn, needle: string) {
  return sql`lower(${column}) like ${`%${escapeLike(needle)}%`} escape '\\'`;
}

function buildPagesWhere(auditId: string, params: AuditPagesParams) {
  const clauses: (SQL | undefined)[] = [eq(auditPages.auditId, auditId)];
  const query = params.query?.toLocaleLowerCase();
  if (query) {
    clauses.push(
      or(
        containsText(auditPages.url, query),
        containsText(auditPages.title, query),
        containsText(auditPages.metaDescription, query),
      ),
    );
  }
  if (params.urlContains) {
    clauses.push(
      containsText(auditPages.url, params.urlContains.toLocaleLowerCase()),
    );
  }
  if (params.statusCode !== undefined) {
    clauses.push(eq(auditPages.statusCode, params.statusCode));
  }
  if (params.status === "missing") clauses.push(isNull(auditPages.statusCode));
  if (params.status === "ok") {
    clauses.push(
      gte(auditPages.statusCode, 200),
      lt(auditPages.statusCode, 300),
    );
  }
  if (params.status === "redirect") {
    clauses.push(
      gte(auditPages.statusCode, 300),
      lt(auditPages.statusCode, 400),
    );
  }
  if (params.status === "error") clauses.push(gte(auditPages.statusCode, 400));
  if (params.fetchClass !== "all") {
    clauses.push(eq(auditPages.fetchClass, params.fetchClass));
  }
  // A bound excludes pages with no value, like the old client-side filter.
  if (params.minWords != null) {
    clauses.push(gte(auditPages.wordCount, params.minWords));
  }
  if (params.maxWords != null) {
    clauses.push(lte(auditPages.wordCount, params.maxWords));
  }
  if (params.minResponseMs != null) {
    clauses.push(gte(auditPages.responseTimeMs, params.minResponseMs));
  }
  if (params.maxResponseMs != null) {
    clauses.push(lte(auditPages.responseTimeMs, params.maxResponseMs));
  }
  if (params.missingAlt === "yes") {
    clauses.push(sql`${auditPages.imagesMissingAlt} > 0`);
  }
  if (params.missingAlt === "no") {
    clauses.push(sql`${auditPages.imagesMissingAlt} <= 0`);
  }
  return and(...clauses);
}

// Blank values sort last in both directions, as the table did client-side.
function buildPagesOrderBy(params: AuditPagesParams): SQL[] {
  const direction = params.order === "desc" ? desc : asc;
  const nullableLast = (column: AnyColumn) => [
    sql`${column} is null`,
    direction(column),
  ];
  const sortKeys: Record<AuditPagesParams["sort"], SQL[]> = {
    url: [direction(auditPages.url)],
    statusCode: nullableLast(auditPages.statusCode),
    title: [
      sql`coalesce(${auditPages.title}, '') = ''`,
      direction(auditPages.title),
    ],
    h1Count: [direction(auditPages.h1Count)],
    wordCount: [direction(auditPages.wordCount)],
    images: [
      direction(auditPages.imagesMissingAlt),
      direction(auditPages.imagesTotal),
    ],
    responseTimeMs: nullableLast(auditPages.responseTimeMs),
  };
  // The id tiebreak keeps rows from repeating or vanishing across pages.
  return [...sortKeys[params.sort], asc(auditPages.id)];
}

export async function listAuditPages(
  auditId: string,
  params: AuditPagesParams,
) {
  const where = buildPagesWhere(auditId, params);
  const [rows, totals] = await Promise.all([
    db
      .select({
        id: auditPages.id,
        url: auditPages.url,
        statusCode: auditPages.statusCode,
        redirectUrl: auditPages.redirectUrl,
        title: auditPages.title,
        metaDescription: auditPages.metaDescription,
        h1Count: auditPages.h1Count,
        wordCount: auditPages.wordCount,
        imagesTotal: auditPages.imagesTotal,
        imagesMissingAlt: auditPages.imagesMissingAlt,
        fetchClass: auditPages.fetchClass,
        responseTimeMs: auditPages.responseTimeMs,
        isIndexable: auditPages.isIndexable,
        crawlDepth: auditPages.crawlDepth,
        inSitemap: auditPages.inSitemap,
        internalLinkCount: auditPages.internalLinkCount,
        // Only a flagged page shows its blank title as "missing": a 200 that
        // isn't HTML (robots.txt) legitimately has none.
        // Table-qualified by hand: Drizzle writes columns unqualified in a
        // one-table select, which would bind both sides to audit_issues.
        missingTitle: sql<boolean>`exists (
          select 1 from audit_issues
          where audit_issues.page_id = audit_pages.id
          and audit_issues.issue_type = 'missing-title'
        )`.mapWith(Boolean),
      })
      .from(auditPages)
      .where(where)
      .orderBy(...buildPagesOrderBy(params))
      .limit(params.pageSize)
      .offset((params.page - 1) * params.pageSize),
    db.select({ total: count() }).from(auditPages).where(where),
  ]);
  return { rows, totalCount: totals[0]?.total ?? 0 };
}

export async function listAuditIssues(
  auditId: string,
  params: {
    issueType?: string;
    severity?: "critical" | "warning" | "info";
    page: number;
    pageSize: number;
  },
) {
  return (
    db
      .select({
        id: auditIssues.id,
        pageUrl: auditIssues.pageUrl,
        issueType: auditIssues.issueType,
        severity: auditIssues.severity,
        detailsJson: auditIssues.detailsJson,
      })
      .from(auditIssues)
      .where(
        and(
          eq(auditIssues.auditId, auditId),
          params.issueType
            ? eq(auditIssues.issueType, params.issueType)
            : undefined,
          params.severity
            ? eq(auditIssues.severity, params.severity)
            : undefined,
        ),
      )
      // Severity first, so a cut-off list drops info rows, never critical ones.
      .orderBy(
        sql`case ${auditIssues.severity} when 'critical' then 0 when 'warning' then 1 else 2 end`,
        asc(auditIssues.issueType),
        asc(auditIssues.pageUrl),
        asc(auditIssues.id),
      )
      .limit(params.pageSize)
      .offset((params.page - 1) * params.pageSize)
  );
}
