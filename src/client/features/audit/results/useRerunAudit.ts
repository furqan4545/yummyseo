import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { AuditResultsData } from "@/client/features/audit/results/types";
import { startAudit } from "@/serverFunctions/audit";
import { MIN_AUDIT_PAGES } from "@/shared/audit-limits";

/**
 * Starts the audit again with the same URL, page limit (unless `maxPages`
 * raises it), exclusions and Lighthouse setting, then opens the new audit.
 */
export function useRerunAudit({
  projectId,
  audit,
  renderJavaScript,
  maxPages = audit.config.maxPages,
}: {
  projectId: string;
  audit: AuditResultsData["audit"];
  renderJavaScript: boolean;
  maxPages?: number;
}) {
  const navigate = useNavigate();
  return useMutation({
    mutationFn: () =>
      startAudit({
        data: {
          projectId,
          startUrl: audit.startUrl,
          // An audit the month's free pages cut below the minimum asks for
          // the minimum; the server cuts it to what's left.
          maxPages: Math.max(MIN_AUDIT_PAGES, maxPages),
          lighthouseStrategy: audit.config.lighthouseStrategy,
          renderJavaScript,
          excludePaths: audit.config.excludePaths,
        },
      }),
    onSuccess: (result) => {
      void navigate({
        to: "/p/$projectId/audit",
        params: { projectId },
        search: { auditId: result.auditId, tab: "report" },
      });
    },
  });
}
