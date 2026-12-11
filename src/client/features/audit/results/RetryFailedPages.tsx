import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowClockwiseIcon, LinkBreakIcon } from "@phosphor-icons/react";
import { fmtInt, Spinner } from "@/client/components/optic";
import { refreshAuditQueries } from "@/client/features/audit/auditQueryCache";
import { Notice } from "@/client/features/audit/display";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import type { AuditResultsData } from "@/client/features/audit/results/types";
import { retryFailedAuditPages } from "@/serverFunctions/audit";

/**
 * Pages that didn't load and a retry could check again. None on an audit
 * that rendered JavaScript: rendering them again would spend credits.
 */
export function failedPagesToRetry(data: AuditResultsData) {
  if (data.audit.config.renderJavaScript === true) return 0;
  return data.fetchClassCounts.error + data.fetchClassCounts.rate_limited;
}

/**
 * Pages that didn't load (a fetch error, or still rate limited) and a way to
 * check just those again, free, while the audit's crawl is kept. Once it's
 * gone, Run again is the way.
 */
export function RetryFailedPages({
  projectId,
  auditId,
  failed,
  kept,
}: {
  projectId: string;
  auditId: string;
  failed: number;
  /** The audit's crawl is still kept, so its pages can be queued again. */
  kept: boolean;
}) {
  const queryClient = useQueryClient();
  const retry = useMutation({
    mutationFn: () => retryFailedAuditPages({ data: { projectId, auditId } }),
    // The error shows under the button.
    meta: { errorToast: false },
    // The status flips to running; the report is rebuilt when the run ends.
    onSuccess: () => refreshAuditQueries(queryClient, projectId, auditId),
  });
  const pages = failed === 1 ? "page" : "pages";

  return (
    <Notice
      icon={<LinkBreakIcon />}
      title={`${fmtInt(failed)} ${pages} didn't load`}
      actions={
        kept ? (
          <>
            <button
              type="button"
              className="o-btn o-btn-secondary o-sm"
              // Started once: the audit is running until the report is back.
              disabled={retry.isPending || retry.isSuccess}
              onClick={() => retry.mutate()}
            >
              {retry.isPending ? (
                <Spinner size="xs" />
              ) : (
                <ArrowClockwiseIcon aria-hidden />
              )}
              Retry {fmtInt(failed)} failed {pages}
            </button>
            {retry.isError ? (
              <p className="o-bad-text" role="alert">
                {getStandardErrorMessage(
                  retry.error,
                  "Couldn't retry the pages.",
                )}
              </p>
            ) : null}
          </>
        ) : null
      }
    >
      {kept
        ? `Retrying checks only ${failed === 1 ? "that page" : "those pages"} again and updates the report. It's free.`
        : `The saved crawl has expired, so run the audit again to check ${failed === 1 ? "it" : "them"}.`}
    </Notice>
  );
}
