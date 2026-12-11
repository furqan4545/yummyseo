import { useState } from "react";
import { Btn, Spinner } from "@/client/components/optic";
import type { SiteRun } from "@/client/features/audit/results/usePageReviews";
import { aiReportModelName } from "@/shared/audit-ai-report";

/**
 * A whole-site run as it goes, read from the server: pages checked so far.
 * It has no Stop: the pages already sent to the model are paid for either
 * way, and the run is safe to leave. `free` is the free check of a few pages.
 */
export function SiteRunLine({
  run,
  free = false,
  onView,
}: {
  run: SiteRun;
  free?: boolean;
  onView?: () => void;
}) {
  return (
    // Not a live region: the count changes on every poll. SiteRunStatus
    // says when the run starts and ends.
    <div className="o-aioffer-line o-aisite">
      <Spinner />
      <p>
        <b>
          {free ? "Free AI check" : "Checking every page"}
          {run.model ? ` with ${aiReportModelName(run.model)}` : null}:{" "}
          {run.done} of {run.total}
          {free ? " pages" : null}
        </b>
        {run.failed > 0 ? ` · ${run.failed} couldn't be checked` : null}. It
        keeps going if you reload or close this page.
      </p>
      <span
        className="o-aisite-bar"
        role="progressbar"
        aria-label="Pages checked"
        aria-valuemin={0}
        aria-valuemax={run.total}
        aria-valuenow={run.done}
      >
        <i
          style={{
            width: `${Math.round((run.done / Math.max(run.total, 1)) * 100)}%`,
          }}
        />
      </span>
      {onView ? (
        <span className="o-aisite-btns">
          <Btn size="sm" variant="quiet" onClick={onView}>
            Open AI report
          </Btn>
        </span>
      ) : null}
    </div>
  );
}

/**
 * Tells screen readers when a whole-site run starts and when it ends. It
 * stays mounted around the run's line, which comes and goes.
 */
export function SiteRunStatus({ running }: { running: boolean }) {
  const [was, setWas] = useState(running);
  const [news, setNews] = useState("");
  if (running !== was) {
    setWas(running);
    setNews(running ? "Checking every page." : "Every page is checked.");
  }
  return (
    <span className="o-sr" role="status">
      {news}
    </span>
  );
}
