import { useQuery } from "@tanstack/react-query";
import {
  ArrowClockwiseIcon,
  ArrowRightIcon,
  CheckIcon,
  ClockCounterClockwiseIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { Btn, Spinner } from "@/client/components/optic";
import { formatStartedAt } from "@/client/features/audit/shared";
import type { AuditResultsData } from "@/client/features/audit/results/types";
import { SiteReviewSection } from "@/client/features/audit/results/SiteReviewSection";
import {
  PageCard,
  ToneMark,
} from "@/client/features/audit/results/VisualPageCard";
import { GetCreditsButton } from "@/client/features/billing/InsufficientCreditsError";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { getAuditProblemPages } from "@/serverFunctions/audit";
import type { AiPageReviewRow } from "@/shared/audit-ai-page-review";
import {
  aiReportModelName,
  type AuditAiReportState,
} from "@/shared/audit-ai-report";
import { displayPath } from "@/shared/audit-issue-details";
import { getIssueDescriptor } from "@/shared/audit-issues";
import { markPage, type MarkTone } from "@/shared/audit-page-marks";
import type { ErrorCode } from "@/shared/error-codes";

type ReadyState = Extract<AuditAiReportState, { status: "ready" }>;

/** Why a report couldn't be written, in words the person can act on. */
export function failureText(code: ErrorCode) {
  switch (code) {
    case "UPSTREAM_UNAVAILABLE":
      return "The AI model didn't answer in time, or its answer couldn't be used. Try again in a moment.";
    case "VALIDATION_ERROR":
      return "AI reports need a finished audit with crawled pages.";
    case "CONFLICT":
      return "Another report for this audit started at the same time. Try again to see where it stands.";
    default:
      return getStandardErrorMessage(new Error(code));
  }
}

const toneOfIssue = (issueType: string | undefined): MarkTone =>
  issueType && getIssueDescriptor(issueType)?.severity === "critical"
    ? "red"
    : "yellow";

/**
 * The visual report: the worst pages as Google shows them, with the part of
 * a title or description that gets cut off marked, a missing one marked,
 * and every other problem as a red or yellow line. The marks come from fixed
 * rules, so they show before any AI runs. With an AI report, its verdict,
 * first fixes and per-page fixes and rewrites sit on the same pages.
 */
export function AiVisualReport({
  projectId,
  data,
  ai,
  reviews,
  failure,
  hosted,
  onRegenerate,
  onShowIssue,
  onShowPage,
  onShowAllPages,
}: {
  projectId: string;
  data: AuditResultsData;
  /** The AI report, when one is ready. */
  ai: ReadyState | null;
  /** Every page and what the whole-site AI analysis found; null loading. */
  reviews: AiPageReviewRow[] | null;
  /** Why the last try at a new report failed; this one stays. */
  failure: ErrorCode | null;
  hosted: boolean;
  /** Absent when no new report can be written here. */
  onRegenerate?: () => void;
  onShowIssue: (issueType: string) => void;
  onShowPage: (url: string) => void;
  onShowAllPages: () => void;
}) {
  const auditId = data.audit.id;
  const host = data.canonicalHost;
  const pages = useQuery({
    queryKey: ["audit-problem-pages", projectId, auditId],
    queryFn: () => getAuditProblemPages({ data: { projectId, auditId } }),
  });
  const report = ai?.report ?? null;
  const aiByPath = new Map(report?.pages.map((page) => [page.page, page]));
  const health = data.pageHealth;
  const redPages = health.critical + health.failed;
  const yellowPages = health.warning + health.notice;
  const shown = pages.data?.length ?? 0;
  const more = redPages + yellowPages - shown;
  const regenerate = (label: string) =>
    onRegenerate ? (
      <Btn size="sm" onClick={onRegenerate}>
        {label}
      </Btn>
    ) : null;

  return (
    <article className="o-vr" aria-label="Visual report">
      {failure && ai ? (
        <div className="o-error-strip" role="alert">
          <WarningIcon aria-hidden />
          <span>
            {failure === "INSUFFICIENT_CREDITS"
              ? "Not enough AI pages for a new report. This one stays."
              : `Couldn't write a new report, so this one stays. ${failureText(failure)}`}
            {hosted && failure !== "INSUFFICIENT_CREDITS"
              ? " No pages were taken."
              : null}
          </span>
          {failure === "INSUFFICIENT_CREDITS" ? (
            <GetCreditsButton />
          ) : (
            regenerate("Try again")
          )}
        </div>
      ) : ai?.stale ? (
        <div className="o-aireport-note">
          <ClockCounterClockwiseIcon aria-hidden />
          <span>
            The audit has changed since this report was written, so it may not
            match the pages below.
          </span>
          {regenerate("Regenerate")}
        </div>
      ) : null}

      {report ? <h3 className="o-vr-verdict">{report.verdict}</h3> : null}

      {report && report.fixFirst.length > 0 ? (
        <section className="o-vr-sec" aria-labelledby="vr-first">
          <h4 className="o-sub-title" id="vr-first">
            Fix these first
          </h4>
          <ol className="o-vr-first">
            {report.fixFirst.map((item, index) => (
              <li
                key={`${index}:${item.action}`}
                data-tone={toneOfIssue(item.issueType)}
              >
                <ToneMark tone={toneOfIssue(item.issueType)} />
                <span>{item.action}</span>
                {item.issueType ? (
                  <button
                    type="button"
                    className="o-vr-link"
                    onClick={() => onShowIssue(item.issueType ?? "")}
                  >
                    {getIssueDescriptor(item.issueType)?.title ??
                      item.issueType}
                    <ArrowRightIcon aria-hidden />
                  </button>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {reviews ? (
        <SiteReviewSection
          projectId={projectId}
          data={data}
          report={report}
          rows={reviews}
          onShowPage={onShowPage}
        />
      ) : null}

      <section className="o-vr-sec" aria-labelledby="vr-pages">
        <h4 className="o-sub-title" id="vr-pages">
          Problems the audit found
        </h4>
        {/* The audit's own count, above the cards it counts; an every-page
            AI check counts its pages in its own section. */}
        <ul className="o-vr-tally" aria-label="Pages by the audit's checks">
          {redPages > 0 ? (
            <li data-tone="red">
              <i className="o-vr-dot" aria-hidden />
              <b>{redPages}</b> {redPages === 1 ? "page" : "pages"} with
              critical problems
            </li>
          ) : null}
          <li data-tone="yellow">
            <i className="o-vr-dot" aria-hidden />
            <b>{yellowPages}</b> {yellowPages === 1 ? "page" : "pages"} to
            improve
          </li>
          <li data-tone="good">
            <CheckIcon weight="bold" aria-hidden />
            <b>{health.good}</b> {health.good === 1 ? "page" : "pages"} fine
          </li>
        </ul>
        {pages.isPending ? (
          <div className="o-load-line" role="status">
            <Spinner />
            <span>Loading the pages</span>
          </div>
        ) : pages.isError ? (
          <p className="o-bad-text" role="alert">
            {getStandardErrorMessage(
              pages.error,
              "Couldn't load the pages. Try again in a moment.",
            )}
          </p>
        ) : pages.data.length === 0 ? (
          <p className="o-vr-clean">
            <CheckIcon weight="bold" aria-hidden />
            No problems on any page.
          </p>
        ) : (
          <ul className="o-vr-pages">
            {pages.data.map((page) => {
              const path = displayPath(page.url, host);
              return (
                <PageCard
                  key={page.url}
                  url={page.url}
                  path={path}
                  host={host}
                  marks={markPage(page, host)}
                  ai={aiByPath.get(path)}
                  onShowPage={onShowPage}
                />
              );
            })}
          </ul>
        )}
        {more > 0 && pages.data ? (
          <p className="o-vr-more">
            {more} more {more === 1 ? "page has" : "pages have"} problems.{" "}
            <button
              type="button"
              className="o-vr-link"
              onClick={onShowAllPages}
            >
              See every page
              <ArrowRightIcon aria-hidden />
            </button>
          </p>
        ) : null}
      </section>

      {report && (report.good.length > 0 || report.aiAnswers.length > 0) ? (
        <div className="o-vr-pair">
          {report.good.length > 0 ? (
            <section aria-labelledby="vr-good">
              <h4 className="o-sub-title" id="vr-good">
                Already good
              </h4>
              <ul className="o-vr-list" data-kind="good">
                {report.good.map((item, index) => (
                  <li key={`${index}:${item}`}>
                    <CheckIcon weight="bold" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {report.aiAnswers.length > 0 ? (
            <section aria-labelledby="vr-ai">
              <h4 className="o-sub-title" id="vr-ai">
                Get cited in AI answers
              </h4>
              <ul className="o-vr-list">
                {report.aiAnswers.map((item, index) => (
                  <li key={`${index}:${item}`}>
                    <i className="o-vr-bullet" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}

      {ai ? (
        <footer className="o-aireport-foot">
          <p>
            Written {formatStartedAt(ai.generatedAt)}
            {ai.model ? ` with ${aiReportModelName(ai.model)}` : ""}. AI can get
            things wrong, so check each fix before you make it.
          </p>
          {onRegenerate ? (
            <Btn
              variant="quiet"
              size="sm"
              icon={<ArrowClockwiseIcon aria-hidden />}
              onClick={onRegenerate}
            >
              Regenerate
            </Btn>
          ) : null}
        </footer>
      ) : null}
    </article>
  );
}
