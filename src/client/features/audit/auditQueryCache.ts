import type { QueryClient } from "@tanstack/react-query";

/**
 * Refreshes everything cached about one audit, for when it changes under the
 * cache: a continued crawl starts, or a run ends. The audit's own data is
 * dropped rather than marked stale, so a report from before the run is never
 * shown as current while the new one loads. Its status, the project's audit
 * history, the free pages left this month and the dashboard's latest-audit
 * card are refetched in place. Some keys hold the id inside an audit ref
 * object, so keys are matched as JSON.
 */
export async function refreshAuditQueries(
  queryClient: QueryClient,
  projectId: string,
  auditId: string,
) {
  const isAboutAudit = (key: readonly unknown[]) =>
    JSON.stringify(key).includes(auditId);
  await Promise.all([
    queryClient.resetQueries({
      predicate: ({ queryKey }) =>
        queryKey[0] !== "audit-status" && isAboutAudit(queryKey),
    }),
    queryClient.invalidateQueries({
      predicate: ({ queryKey }) =>
        (queryKey[0] === "audit-status" && isAboutAudit(queryKey)) ||
        ((queryKey[0] === "audit-history" ||
          queryKey[0] === "crawl-quota" ||
          queryKey[0] === "dashboardOverview") &&
          queryKey[1] === projectId),
    }),
  ]);
}
