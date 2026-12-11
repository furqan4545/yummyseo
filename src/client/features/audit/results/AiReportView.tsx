import { useState } from "react";
import { WarningIcon } from "@phosphor-icons/react";
import { Btn, ConfirmAction, SectionMessage } from "@/client/components/optic";
import { AiModelPicker } from "@/client/features/audit/results/AiPickers";
import { AiVisualReport } from "@/client/features/audit/results/AiVisualReport";
import type { AuditResultsData } from "@/client/features/audit/results/types";
import { useAiReport } from "@/client/features/audit/results/useAiReport";
import { usePageReviews } from "@/client/features/audit/results/usePageReviews";
import { useSamAccess } from "@/client/features/sam/useSamAccess";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  DEFAULT_AI_REPORT_MODEL,
  aiReportCostText,
  type AiReportModelId,
} from "@/shared/audit-ai-report";

/**
 * The AI report tab. On top, the AI analysis offer: what exists, a run in
 * progress, and the way to start one (a summary, or every page). Below, the
 * visual report: every page the AI checked with its problems marked, the
 * summary when there is one, and the pages the audit's own rules flag. The
 * free path, a prompt for the person's own AI, sits beside every way to
 * start a run.
 */
export function AiReportView({
  projectId,
  data,
  onShowIssue,
  onShowPage,
  onShowAllPages,
}: {
  projectId: string;
  data: AuditResultsData;
  onShowIssue: (issueType: string) => void;
  onShowPage: (url: string) => void;
  onShowAllPages: () => void;
}) {
  const auditId = data.audit.id;
  const { hosted, report, state, generate, errorCode } = useAiReport(
    projectId,
    auditId,
  );
  const pages = usePageReviews(projectId, auditId);
  const access = useSamAccess(projectId);
  // The ready report a regeneration would replace, while the person picks
  // its model; nothing runs until they confirm.
  const [confirming, setConfirming] = useState<string | null>(null);
  const [regenModel, setRegenModel] = useState<AiReportModelId>(
    DEFAULT_AI_REPORT_MODEL,
  );
  const regenCost = aiReportCostText(regenModel, hosted);
  const ready = state?.status === "ready" ? state : null;

  return (
    <div className="o-aitab">
      {/* The AI offer sits above the results tabs on every tab; here
          only a failed load says so. */}
      {report.isError ? (
        <div className="o-aitab-top">
          <SectionMessage
            icon={WarningIcon}
            tone="bad"
            title="Couldn't load the AI report"
            actions={
              <Btn
                size="sm"
                pending={report.isFetching}
                onClick={() => void report.refetch()}
              >
                Try again
              </Btn>
            }
          >
            {getStandardErrorMessage(
              report.error,
              "Something went wrong. Try again in a moment.",
            )}
          </SectionMessage>
        </div>
      ) : null}
      <AiVisualReport
        projectId={projectId}
        data={data}
        ai={ready}
        reviews={pages.reviews.data ?? null}
        // Only while the report a regeneration failed to replace shows: one
        // that landed after all (the request dropped, the run went on) is
        // the new report, not a failure.
        failure={
          ready && generate.variables?.replacing === ready.generatedAt
            ? errorCode
            : null
        }
        hosted={hosted}
        onRegenerate={
          ready && access.status === "ready"
            ? () => setConfirming(ready.generatedAt)
            : undefined
        }
        onShowIssue={onShowIssue}
        onShowPage={onShowPage}
        onShowAllPages={onShowAllPages}
      />
      {confirming ? (
        <ConfirmAction
          className="o-area-audit-pop"
          title="Write a new AI report?"
          confirmLabel={`Write new report · ${regenCost}`}
          tone="default"
          onClose={() => setConfirming(null)}
          onConfirm={() => {
            setConfirming(null);
            generate.mutate({ model: regenModel, replacing: confirming });
          }}
          extra={
            <AiModelPicker
              value={regenModel}
              onChange={setRegenModel}
              hosted={hosted}
            />
          }
        >
          The new report replaces this one. If it can&apos;t be written, this
          one stays
          {hosted ? " and no AI pages are taken" : null}.
        </ConfirmAction>
      ) : null}
    </div>
  );
}
