import { Fragment, useMemo, type ReactNode } from "react";
import { fmtInt } from "@/client/components/optic";
import type {
  AuditLighthouseRow,
  AuditResultsData,
} from "@/client/features/audit/results/types";
import { isLighthouseFailure } from "@/client/features/audit/results/AuditResultsTableFilterLogic";
import {
  PAGE_STATE_META,
  PAGE_STATES,
  PageStateIcon,
  type PageState,
} from "@/client/features/audit/results/pageHealth";
import { fmtDuration, fmtMs, scoreBand } from "@/client/features/audit/display";
import { parseDbTimestamp } from "@/client/lib/db-timestamp";

/* ═══════════════ Overview ═══════════════ */

function useLighthouseAverages(lighthouse: AuditLighthouseRow[]) {
  return useMemo(() => {
    const ok = lighthouse.filter((row) => !isLighthouseFailure(row));
    const average = (
      key: "performanceScore" | "seoScore" | "accessibilityScore",
    ) => {
      const values = ok
        .map((row) => row[key])
        .filter((value): value is number => value != null);
      if (values.length === 0) return null;
      return Math.round(
        values.reduce((sum, value) => sum + value, 0) / values.length,
      );
    };
    return {
      checks: lighthouse.length,
      failed: lighthouse.length - ok.length,
      performance: average("performanceScore"),
      accessibility: average("accessibilityScore"),
      seo: average("seoScore"),
    };
  }, [lighthouse]);
}

const BAND_WORD = { good: "Good", fair: "Needs work", poor: "Poor" } as const;

function ScoreMetric({
  label,
  score,
}: {
  label: string;
  score: number | null;
}) {
  const band = scoreBand(score);
  return (
    <div className="o-metric">
      <dt>{label}</dt>
      <dd>
        <span className={score == null ? "o-v o-nil" : "o-v"}>
          {score ?? "–"}
        </span>
        {band ? (
          <span className="o-band-word" data-band={band}>
            {BAND_WORD[band]}
          </span>
        ) : null}
      </dd>
    </div>
  );
}

export function Overview({
  data,
  notChecked,
}: {
  data: AuditResultsData;
  /** Pages the crawl found but didn't visit (it stopped at its page limit). */
  notChecked: number;
}) {
  const { audit, pageHealth } = data;
  const lighthouse = useLighthouseAverages(data.lighthouse);
  const took =
    audit.completedAt != null
      ? parseDbTimestamp(audit.completedAt).getTime() -
        parseDbTimestamp(audit.startedAt).getTime()
      : null;
  const excludePaths = audit.config.excludePaths ?? [];
  const withIssues = data.pageCount - pageHealth.good;
  const facts: ReactNode[] = [
    <span key="url" className="o-ov-url" title={audit.startUrl}>
      {audit.startUrl}
    </span>,
    // The Continue panel names the limit when the audit stopped at it.
    notChecked > 0 ? null : `${fmtInt(audit.config.maxPages)}-page limit`,
    took != null && took > 0 ? `took ${fmtDuration(took)}` : null,
    audit.config.renderJavaScript ? "JavaScript rendered" : null,
    lighthouse.checks > 0 ? (
      <span key="lh">
        Lighthouse scores average{" "}
        {fmtInt(lighthouse.checks - lighthouse.failed)} checks
        {lighthouse.failed > 0 ? (
          <span className="o-bad-text">
            {" "}
            ({fmtInt(lighthouse.failed)} failed)
          </span>
        ) : null}
      </span>
    ) : null,
    excludePaths.length > 0 ? (
      <span key="skip">
        Skipped{" "}
        {excludePaths.map((path, index) => (
          <Fragment key={path}>
            {index > 0 ? ", " : null}
            <code>{path}</code>
          </Fragment>
        ))}
        , so orphan pages weren't checked
      </span>
    ) : null,
  ].filter(Boolean);

  return (
    <section
      className="o-panel o-thick o-cast o-audit-ov"
      aria-labelledby="audit-summary-title"
    >
      <h2 id="audit-summary-title" className="o-sr">
        Summary
      </h2>
      <div className="o-ov-row">
        <dl className="o-metrics">
          <div className="o-metric">
            <dt>Pages checked</dt>
            <dd>
              <span className="o-v">{fmtInt(data.pageCount)}</span>
              {notChecked > 0 ? (
                <span className="o-u">
                  of {fmtInt(data.pageCount + notChecked)} found
                </span>
              ) : null}
            </dd>
          </div>
          <div className="o-metric">
            <dt>Pages with issues</dt>
            <dd>
              <span className="o-v">{fmtInt(withIssues)}</span>
            </dd>
          </div>
          <div className="o-metric">
            <dt>Average response</dt>
            <dd>
              <span className="o-v">
                {data.pageCount > 0 ? fmtMs(data.averageResponseMs) : "–"}
              </span>
            </dd>
          </div>
          {lighthouse.checks > 0 ? (
            <>
              <ScoreMetric label="Performance" score={lighthouse.performance} />
              <ScoreMetric label="SEO" score={lighthouse.seo} />
              <ScoreMetric
                label="Accessibility"
                score={lighthouse.accessibility}
              />
            </>
          ) : null}
        </dl>
      </div>
      <PageMap counts={{ ...pageHealth, unchecked: notChecked }} />
      <p className="o-ov-foot">
        <span className="o-ov-facts">
          {facts.map((fact, index) => (
            <span key={index} className="o-ov-fact">
              {fact}
            </span>
          ))}
        </span>
      </p>
    </section>
  );
}

/** Squares drawn at most; past this, one square stands for several pages. */
const MAX_SQUARES = 1_000;

/**
 * Every page as one square, worst first, and a legend that names each state
 * with its own icon. Hovering a legend entry dims the other squares.
 */
function PageMap({ counts }: { counts: Record<PageState, number> }) {
  const total = PAGE_STATES.reduce((sum, state) => sum + counts[state], 0);
  if (total === 0) return null;
  const perSquare = Math.ceil(total / MAX_SQUARES);
  return (
    <div className="o-pmap">
      <div className="o-pmap-grid" aria-hidden>
        {PAGE_STATES.flatMap((state) =>
          Array.from(
            { length: Math.ceil(counts[state] / perSquare) },
            (_, index) => <i key={`${state}-${index}`} data-state={state} />,
          ),
        )}
      </div>
      <ul className="o-pmap-legend">
        {PAGE_STATES.map((state) =>
          counts[state] > 0 || state === "good" ? (
            <li key={state} data-state={state}>
              <PageStateIcon state={state} />
              <b className="o-tnum">{fmtInt(counts[state])}</b>
              {counts[state] === 1
                ? PAGE_STATE_META[state].one
                : PAGE_STATE_META[state].many}
            </li>
          ) : null,
        )}
        {perSquare > 1 ? (
          <li className="o-pmap-scale">
            Each square is {fmtInt(perSquare)} pages
          </li>
        ) : null}
      </ul>
    </div>
  );
}
