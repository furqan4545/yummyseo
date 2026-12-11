import { useEffect, useRef, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowSquareOutIcon,
  CaretLeftIcon,
  CaretRightIcon,
} from "@phosphor-icons/react";
import { fmtInt } from "@/client/components/optic";
import { getIssueDescriptor } from "@/shared/audit-issues";
import { getAuditPages } from "@/serverFunctions/audit";
import {
  fetchIssueRows,
  usePagesWithIssues,
  type AuditRef,
} from "@/client/features/audit/results/issueData";
import {
  describeIssue,
  displayPath,
  resolveIssueSeverity,
  type IssueGroup,
} from "@/shared/audit-issue-details";
import { Linked } from "@/client/features/audit/results/IssueDetail";
import type { AuditIssueRow } from "@/client/features/audit/results/types";
import {
  ISSUE_PROMPT_PAGES,
  issuePrompt,
} from "@/client/features/audit/results/fixPrompt";
import { CopyPromptButton } from "@/client/features/audit/results/CopyPromptButton";
import {
  fmtMs,
  HttpCode,
  SeverityLabel,
} from "@/client/features/audit/display";

/**
 * One page, opened from the Pages list: what the crawl saw, a link to the
 * live page, and every issue on it (or that it has none).
 */
export function PageView({
  auditRef,
  groups,
  issueCount,
  pageCount,
  canonicalHost,
  url,
  onBack,
  onShowIssue,
}: {
  auditRef: AuditRef;
  groups: IssueGroup[];
  /** Every issue in the audit, to know whether they can be grouped. */
  issueCount: number;
  pageCount: number;
  canonicalHost: string;
  url: string;
  onBack: () => void;
  onShowIssue: (issueType: string) => void;
}) {
  const { query, pages, tooMany } = usePagesWithIssues(auditRef, issueCount);
  // The row that opened the page is gone: keep keyboard focus in the view,
  // and bring its top into sight when the row was far down the list.
  const backRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    backRef.current?.focus({ preventScroll: true });
    backRef.current?.scrollIntoView({ block: "nearest" });
  }, [url]);
  // null: too many issues in the audit to group them by page.
  const issues =
    issueCount === 0
      ? []
      : tooMany || query.isError
        ? null
        : pages
          ? (pages.find((page) => page.url === url)?.issues ?? [])
          : undefined;
  return (
    <div className="o-pview">
      <div className="o-pview-bar">
        <button
          ref={backRef}
          type="button"
          className="o-btn o-btn-quiet o-sm o-pview-back"
          onClick={onBack}
        >
          <CaretLeftIcon aria-hidden />
          All pages
        </button>
      </div>
      {issues === undefined ? (
        <DetailGhost />
      ) : (
        <PageDetail
          key={url}
          auditRef={auditRef}
          groups={groups}
          pageCount={pageCount}
          url={url}
          issues={issues}
          canonicalHost={canonicalHost}
          onShowIssue={onShowIssue}
        />
      )}
    </div>
  );
}

function DetailGhost() {
  return (
    <div className="o-idetail" aria-hidden>
      <span className="o-ghost" style={{ width: 120 }} />
      <span
        className="o-ghost"
        style={{ width: "48%", height: 14, marginTop: 16 }}
      />
      <span className="o-ghost" style={{ width: "82%", marginTop: 20 }} />
      <span className="o-ghost" style={{ width: "74%", marginTop: 10 }} />
    </div>
  );
}

/** The crawled facts for one page, found by its URL. */
function usePageFacts(auditRef: AuditRef, url: string) {
  return useQuery({
    queryKey: ["audit-page", auditRef, url],
    staleTime: Infinity,
    queryFn: async () => {
      let path = url;
      try {
        const parsed = new URL(url);
        path = parsed.pathname + parsed.search;
      } catch {
        // Not a URL: search for it as typed.
      }
      const result = await getAuditPages({
        data: {
          ...auditRef,
          query: path.length > 1 ? path.slice(0, 200) : url.slice(0, 200),
          page: 1,
          pageSize: 50,
        },
      });
      return result.rows.find((row) => row.url === url) ?? null;
    },
  });
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="o-fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function PageDetail({
  auditRef,
  groups,
  pageCount,
  url,
  issues,
  canonicalHost,
  onShowIssue,
}: {
  auditRef: AuditRef;
  groups: IssueGroup[];
  pageCount: number;
  url: string;
  /** null when the audit has too many issues to list them by page. */
  issues: AuditIssueRow[] | null;
  canonicalHost: string;
  onShowIssue: (issueType: string) => void;
}) {
  const facts = usePageFacts(auditRef, url).data;
  // The prompt covers every page with the issue: a fix at the source (a
  // template, a layout) fixes them together.
  const buildPrompt = (group: IssueGroup) => async () =>
    issuePrompt(
      { ...auditRef, canonicalHost, pageCount },
      group,
      await fetchIssueRows(auditRef, group.issueType, ISSUE_PROMPT_PAGES),
    );
  return (
    <article className="o-idetail" aria-labelledby="page-title">
      <header className="o-idetail-head">
        <h3 id="page-title" className="o-page-title" title={url}>
          {displayPath(url, canonicalHost)}
        </h3>
        <a
          className="o-btn o-btn-secondary o-sm o-open"
          href={url}
          target="_blank"
          rel="noreferrer"
        >
          <ArrowSquareOutIcon aria-hidden />
          Open page
        </a>
      </header>
      {facts ? (
        <>
          {facts.title ? <p className="o-page-name">{facts.title}</p> : null}
          <dl className="o-facts">
            <Fact label="Status">
              <HttpCode
                code={facts.statusCode}
                failed={facts.fetchClass === "error"}
              />
            </Fact>
            <Fact label="Words">{fmtInt(facts.wordCount)}</Fact>
            <Fact label="Response">{fmtMs(facts.responseTimeMs)}</Fact>
            <Fact label="H1 headings">{fmtInt(facts.h1Count)}</Fact>
            <Fact label="Images">
              {facts.imagesMissingAlt > 0
                ? `${fmtInt(facts.imagesMissingAlt)} of ${fmtInt(facts.imagesTotal)} without alt`
                : fmtInt(facts.imagesTotal)}
            </Fact>
            <Fact label="Internal links">
              {fmtInt(facts.internalLinkCount)}
            </Fact>
            <Fact label="Indexable">{facts.isIndexable ? "Yes" : "No"}</Fact>
            <Fact label="In sitemap">{facts.inSitemap ? "Yes" : "No"}</Fact>
          </dl>
        </>
      ) : (
        <div className="o-facts-ghost" aria-hidden>
          <span className="o-ghost" style={{ width: "60%" }} />
        </div>
      )}

      <section className="o-affected" aria-labelledby="page-issues-title">
        <div className="o-sub-head">
          <h4 className="o-sub-title" id="page-issues-title">
            Issues on this page
            {issues && issues.length > 0 ? (
              <span className="o-count o-tnum">{fmtInt(issues.length)}</span>
            ) : null}
          </h4>
        </div>
        {issues === null ? (
          <p className="o-pissues-none">
            This audit found too many issues to list them by page. The Issues
            tab lists each one with its pages.
          </p>
        ) : issues.length === 0 ? (
          <p className="o-pissues-none o-prow-ok">No issues on this page.</p>
        ) : (
          <ul className="o-pissues">
            {issues.map((issue) => {
              const descriptor = getIssueDescriptor(issue.issueType);
              const group = groups.find(
                (item) => item.issueType === issue.issueType,
              );
              const detail = describeIssue(
                issue.issueType,
                issue.detailsJson,
                canonicalHost,
              );
              return (
                <li key={issue.id}>
                  <div className="o-pissue-head">
                    <SeverityLabel severity={resolveIssueSeverity(issue)}>
                      <button
                        type="button"
                        className="o-pissue-t"
                        title="See every page with this issue"
                        onClick={() => onShowIssue(issue.issueType)}
                      >
                        {descriptor?.title ?? issue.issueType}
                      </button>
                    </SeverityLabel>
                    {group ? (
                      <CopyPromptButton
                        variant="quiet"
                        iconOnly
                        className="o-pissue-copy"
                        build={buildPrompt(group)}
                        ariaLabel={`Copy prompt: ${group.title}`}
                        title={`Copy a prompt for your AI coding agent to fix this issue on all ${group.count.toLocaleString("en-US")} affected ${group.count === 1 ? "page" : "pages"}`}
                      />
                    ) : null}
                  </div>
                  {detail ? <p className="o-url-detail">{detail}</p> : null}
                  {descriptor?.howToFix ? (
                    <details className="o-howto">
                      <summary>
                        <CaretRightIcon aria-hidden />
                        How to fix
                      </summary>
                      <p>
                        <Linked text={descriptor.howToFix} />
                      </p>
                    </details>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </article>
  );
}
