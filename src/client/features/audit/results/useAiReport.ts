import { useEffect, useRef } from "react";
import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { refreshAiPages } from "@/client/features/billing/aiPagesQuery";
import { getErrorCode } from "@/client/lib/error-messages";
import { isHostedClientAuthMode } from "@/lib/auth-mode";
import {
  generateAuditAiReport,
  getAuditAiReport,
} from "@/serverFunctions/audit";
import type {
  AiReportModelId,
  AuditAiReportState,
} from "@/shared/audit-ai-report";

type Run = {
  model: AiReportModelId;
  /** The ready report a regeneration replaces, by when it was written. */
  replacing: string | null;
};

/**
 * The audit's AI report and the one way to write it, shared by the offer
 * above the results and the AI report tab: a run started in one shows as
 * running in the other. The report is written on the server, so this reads
 * its state until it is saved; a reload loses nothing. Nothing runs until
 * `generate.mutate` is called with the model the person picked.
 */
export function useAiReport(projectId: string, auditId: string) {
  const hosted = isHostedClientAuthMode();
  const queryClient = useQueryClient();
  const queryKey = ["audit-ai-report", projectId, auditId] as const;
  const mutationKey = ["audit-ai-report-run", projectId, auditId] as const;
  const report = useQuery({
    queryKey,
    queryFn: () => getAuditAiReport({ data: { projectId, auditId } }),
    // Written on the server, from this tab, another, or an earlier visit.
    refetchInterval: (query) =>
      query.state.data?.status === "generating" ? 3000 : false,
  });
  const generate = useMutation({
    mutationKey,
    mutationFn: (run: Run) =>
      generateAuditAiReport({
        data: {
          projectId,
          auditId,
          model: run.model,
          regenerate: run.replacing !== null,
        },
      }),
    // Failures show where the run was started, with what to do next.
    meta: { errorToast: false },
    onSuccess: (state) => {
      queryClient.setQueryData<AuditAiReportState>(queryKey, state);
    },
    // A failed run leaves the report failed, or on the one it was replacing;
    // a refused one leaves it as it was.
    onError: () => void queryClient.invalidateQueries({ queryKey }),
    // Starting reserves the run's AI pages; a refusal means the balance
    // shown was out of date.
    onSettled: () => {
      if (hosted) refreshAiPages();
    },
  });
  const running = useIsMutating({ mutationKey }) > 0;
  const state = report.data;
  // A failed generation gives its pages back; read the balance again once
  // a generation ends.
  const generating = state?.status === "generating";
  const wasGenerating = useRef(generating);
  useEffect(() => {
    if (hosted && wasGenerating.current && !generating) refreshAiPages();
    wasGenerating.current = generating;
  }, [generating, hosted]);
  return {
    hosted,
    report,
    state,
    generate,
    /** True from the click until the report is saved or the run fails. */
    writing: running || state?.status === "generating",
    errorCode: generate.error
      ? (getErrorCode(generate.error) ?? "INTERNAL_ERROR")
      : null,
  };
}
