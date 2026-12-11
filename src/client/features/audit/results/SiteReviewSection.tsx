import { useState, type ReactNode } from "react";
import {
  ArrowRightIcon,
  CheckIcon,
  DownloadSimpleIcon,
} from "@phosphor-icons/react";
import { sortBy } from "remeda";
import { toast } from "sonner";
import { Btn, CopyButton } from "@/client/components/optic";
import {
  Suggestion,
  ToneMark,
} from "@/client/features/audit/results/VisualPageCard";
import { FreeCheckLine } from "@/client/features/audit/results/FreeCheckLine";
import { fetchIssueRows } from "@/client/features/audit/results/issueData";
import { isFreeCheck } from "@/client/features/audit/results/usePageReviews";
import {
  AUDIT_PROMPT_PAGES,
  isCrawlStop,
  issueSections,
} from "@/client/features/audit/results/fixPrompt";
import type { AuditResultsData } from "@/client/features/audit/results/types";
import { reportHtml } from "@/client/features/audit/results/reportHtml";
import { downloadFile } from "@/client/lib/download";
import type { AiPageReviewRow } from "@/shared/audit-ai-page-review";
import type { AuditAiReport } from "@/shared/audit-ai-report";
import {
  aiReviewPrompt,
  AREA_LABEL,
  pageReviewPrompt,
  redCount,
  sortReviewedPages,
  type ReviewedRow,
} from "@/shared/audit-ai-review-export";
import { displayPath, toIssueGroups } from "@/shared/audit-issue-details";

type Tone = ReviewedRow["review"]["findings"][number]["tone"];

/** Fine pages listed by name before "Show all". */
const FINE_SHOWN = 12;

/**
 * The whole-site AI analysis: every page it checked, worst first, each with
 * the words it is about marked red or yellow and the fix for each; then the
 * pages it found fine and the ones it couldn't read. After the free check
 * alone, a line over them says how many pages it covered and leads to the
 * rest.
 */
export function SiteReviewSection({
  projectId,
  data,
  report,
  rows,
  onShowPage,
}: {
  projectId: string;
  data: AuditResultsData;
  /** The AI summary, when one is written: the copied report leads with it. */
  report: AuditAiReport | null;
  rows: AiPageReviewRow[];
  onShowPage: (url: string) => void;
}) {
  const [allFine, setAllFine] = useState(false);
  const host = data.canonicalHost;
  const { checked, toFix, fine, failed, redPages, notChecked } =
    sortReviewedPages(rows);
  if (checked.length === 0) return null;
  const shownFine = allFine ? fine : fine.slice(0, FINE_SHOWN);
  const freeCheck = isFreeCheck(rows);

  return (
    <section className="o-vr-sec" aria-labelledby="vr-site">
      <div className="o-vr-sec-head">
        <h4 className="o-sub-title" id="vr-site">
          Every page, checked by AI
        </h4>
        <ReviewExport
          projectId={projectId}
          data={data}
          report={report}
          rows={rows}
        />
      </div>
      {freeCheck ? (
        <FreeCheckLine projectId={projectId} auditId={data.audit.id} />
      ) : null}
      <ul className="o-vr-tally" aria-label="Checked pages by state">
        {redPages > 0 ? (
          <li data-tone="red">
            <i className="o-vr-dot" aria-hidden />
            <b>{redPages}</b> with serious problems
          </li>
        ) : null}
        <li data-tone="yellow">
          <i className="o-vr-dot" aria-hidden />
          <b>{toFix.length - redPages}</b> to improve
        </li>
        <li data-tone="good">
          <CheckIcon weight="bold" aria-hidden />
          <b>{fine.length}</b> fine
        </li>
        {/* The free check's line already counts the pages left. */}
        {notChecked > 0 && !freeCheck ? (
          <li>
            <b>{notChecked}</b> not checked yet
          </li>
        ) : null}
      </ul>

      {toFix.length > 0 ? (
        <ul className="o-vr-pages">
          {toFix.map((row) => (
            <PageReviewCard
              key={row.url}
              row={row}
              host={host}
              onShowPage={onShowPage}
            />
          ))}
        </ul>
      ) : null}

      {fine.length > 0 ? (
        <div className="o-vr-fine">
          <CheckIcon weight="bold" aria-hidden />
          <span>
            Nothing to fix on {fine.length}{" "}
            {fine.length === 1 ? "page" : "pages"}:{" "}
            {shownFine.map((row, index) => (
              <span key={row.url}>
                {index > 0 ? ", " : null}
                <button
                  type="button"
                  className="o-vr-link"
                  onClick={() => onShowPage(row.url)}
                >
                  {displayPath(row.url, host)}
                </button>
              </span>
            ))}
            {fine.length > shownFine.length ? (
              <>
                {" "}
                <button
                  type="button"
                  className="o-vr-link"
                  onClick={() => setAllFine(true)}
                >
                  and {fine.length - shownFine.length} more
                </button>
              </>
            ) : null}
          </span>
        </div>
      ) : null}

      {failed.length > 0 ? (
        <p className="o-vr-failed">
          Couldn&apos;t check {failed.length}{" "}
          {failed.length === 1 ? "page" : "pages"}:{" "}
          {failed.map((row) => displayPath(row.url, host)).join(", ")}. They
          count as not checked, so the next run tries them again.
        </p>
      ) : null}
    </section>
  );
}

/**
 * The whole report for the person's own AI: every page's problems and fixes,
 * the AI summary, and what the audit's own checks found. Copy pastes it into
 * a chat as text; Download saves the report as it looks here, as one web
 * page, with the same text at its end.
 */
function ReviewExport({
  projectId,
  data,
  report,
  rows,
}: {
  projectId: string;
  data: AuditResultsData;
  report: AuditAiReport | null;
  rows: AiPageReviewRow[];
}) {
  const [saving, setSaving] = useState(false);
  const host = data.canonicalHost;
  const ref = { projectId, auditId: data.audit.id };

  const build = async () => {
    const groups = toIssueGroups(data.issueGroups).filter(
      (group) => !isCrawlStop(group.issueType),
    );
    const issues = await Promise.all(
      groups.map(async (group) => ({
        group,
        rows: await fetchIssueRows(ref, group.issueType, AUDIT_PROMPT_PAGES),
      })),
    );
    const checks =
      issues.length > 0
        ? [
            "",
            "# What the audit's own checks found",
            `Each list shows up to ${AUDIT_PROMPT_PAGES} pages.`,
            ...issueSections(
              { ...ref, canonicalHost: host, pageCount: data.pageCount },
              issues,
              AUDIT_PROMPT_PAGES,
            ),
          ]
        : [];
    return aiReviewPrompt({ ...ref, host, rows, report }, checks);
  };

  // The report as it shows here, buttons out, with the text above at its
  // end: one file a person opens and an AI reads.
  const download = async (shown: HTMLElement | null) => {
    if (!shown) return;
    setSaving(true);
    try {
      const html = reportHtml(shown, {
        title: `SEO report for ${host}`,
        prompt: await build(),
      });
      downloadFile(html, `${host}-seo-report.html`, "text/html");
    } catch {
      toast.error("Couldn't load the report to download. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="o-vr-actions">
      <CopyButton
        value={build}
        label="Copy for your AI agent"
        successMessage="Report copied. Paste it into your AI agent."
        loadFailed="Couldn't load the report to copy. Try again."
        title="Copy every page's problems and fixes as one prompt for Claude Code, Cursor or ChatGPT"
      />
      <Btn
        size="sm"
        pending={saving}
        icon={<DownloadSimpleIcon aria-hidden />}
        onClick={(event) =>
          void download(event.currentTarget.closest<HTMLElement>(".o-vr"))
        }
        title="Download the whole report as a web page to open, print or upload to your AI"
      >
        Download report
      </Btn>
    </div>
  );
}

/** One checked page: as Google shows it, with the AI's findings marked. */
function PageReviewCard({
  row,
  host,
  onShowPage,
}: {
  row: ReviewedRow;
  host: string;
  onShowPage: (url: string) => void;
}) {
  const { review } = row;
  const path = displayPath(row.url, host);
  const crumbs = path === "/" ? [] : path.split("/").filter(Boolean);
  const red = redCount(review);
  const marks = review.findings.flatMap((finding) =>
    finding.quote ? [{ quote: finding.quote, tone: finding.tone }] : [],
  );
  const inPreview = (quote: string) =>
    [row.title, row.metaDescription].some((text) =>
      text.toLowerCase().includes(quote.toLowerCase()),
    );

  return (
    <li className="o-vr-page" data-tone={red > 0 ? "red" : "yellow"}>
      <header className="o-vr-page-head">
        <ToneMark tone={red > 0 ? "red" : "yellow"} />
        <button
          type="button"
          className="o-vr-path"
          onClick={() => onShowPage(row.url)}
        >
          {path}
        </button>
        <span className="o-vr-n">
          {review.findings.length}{" "}
          {review.findings.length === 1 ? "problem" : "problems"}
        </span>
        <CopyButton
          value={pageReviewPrompt(row, host)}
          label={`Copy fixes for ${path}`}
          successMessage="Fixes copied. Paste them into your AI agent."
          variant="quiet"
          iconOnly
        />
      </header>

      <figure className="o-vr-serp" aria-label="How Google shows this page">
        <p className="o-vr-serp-url">
          {host}
          {crumbs.map((crumb, index) => (
            <span key={`${index}:${crumb}`}> › {crumb}</span>
          ))}
        </p>
        <p className="o-vr-serp-title">
          {row.title ? (
            highlight(row.title, marks)
          ) : (
            <span className="o-vr-missing" data-tone="red">
              No title
            </span>
          )}
        </p>
        <p className="o-vr-serp-desc">
          {row.metaDescription ? (
            highlight(row.metaDescription, marks)
          ) : (
            <span className="o-vr-missing" data-tone="yellow">
              No description
            </span>
          )}
        </p>
      </figure>

      <ol className="o-vr-findings">
        {review.findings.map((finding, index) => (
          <li key={`${index}:${finding.problem}`} data-tone={finding.tone}>
            <ToneMark tone={finding.tone} />
            <div>
              <p className="o-vr-finding">
                <span className="o-vr-area">{AREA_LABEL[finding.area]}</span>
                <b>{finding.problem}</b>
              </p>
              {finding.quote && !inPreview(finding.quote) ? (
                <q className="o-vr-quote">{finding.quote}</q>
              ) : null}
              <p className="o-vr-fixline">
                <ArrowRightIcon aria-hidden />
                <span>{finding.fix}</span>
              </p>
            </div>
          </li>
        ))}
      </ol>

      {review.newTitle || review.newDescription ? (
        <div className="o-vr-fix">
          {review.newTitle ? (
            <Suggestion label="New title" text={review.newTitle} max={60} />
          ) : null}
          {review.newDescription ? (
            <Suggestion
              label="New description"
              text={review.newDescription}
              max={160}
            />
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/**
 * `text` with each quote the AI flagged marked in its tone. Matching ignores
 * case; where two quotes overlap, the first marked wins.
 */
function highlight(text: string, marks: { quote: string; tone: Tone }[]) {
  const lower = text.toLowerCase();
  const ranges: { start: number; end: number; tone: Tone }[] = [];
  for (const mark of marks) {
    const start = lower.indexOf(mark.quote.toLowerCase());
    if (start < 0) continue;
    const end = start + mark.quote.length;
    if (ranges.some((range) => start < range.end && end > range.start)) {
      continue;
    }
    ranges.push({ start, end, tone: mark.tone });
  }
  if (ranges.length === 0) return text;
  const parts: ReactNode[] = [];
  let at = 0;
  for (const range of sortBy(ranges, (item) => item.start)) {
    if (range.start > at) parts.push(text.slice(at, range.start));
    parts.push(
      <mark key={range.start} className="o-vr-hit" data-tone={range.tone}>
        {text.slice(range.start, range.end)}
      </mark>,
    );
    at = range.end;
  }
  if (at < text.length) parts.push(text.slice(at));
  return parts;
}
