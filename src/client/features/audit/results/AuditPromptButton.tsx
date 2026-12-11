import { useMemo, type ComponentProps } from "react";
import type { AuditResultsData } from "@/client/features/audit/results/types";
import { fetchIssueRows } from "@/client/features/audit/results/issueData";
import { toIssueGroups } from "@/shared/audit-issue-details";
import {
  AUDIT_PROMPT_PAGES,
  auditPrompt,
  isCrawlStop,
} from "@/client/features/audit/results/fixPrompt";
import { CopyPromptButton } from "@/client/features/audit/results/CopyPromptButton";

/**
 * Every issue type in the audit as one prompt for an AI coding agent: the
 * free way to get a plan, beside the paid AI report.
 */
export function AuditPromptButton({
  projectId,
  data,
  stoppedEarly,
  label,
  variant,
  size,
}: {
  projectId: string;
  data: AuditResultsData;
  stoppedEarly: boolean;
} & Pick<
  ComponentProps<typeof CopyPromptButton>,
  "label" | "variant" | "size"
>) {
  const groups = useMemo(
    () => toIssueGroups(data.issueGroups),
    [data.issueGroups],
  );
  const ref = { projectId, auditId: data.audit.id };
  // A clean audit, or one whose only issue is the crawl's own limit, has
  // nothing to hand over.
  if (groups.every((group) => isCrawlStop(group.issueType))) return null;
  const build = async () => {
    const issues = await Promise.all(
      groups.map(async (group) => ({
        group,
        rows: await fetchIssueRows(ref, group.issueType, AUDIT_PROMPT_PAGES),
      })),
    );
    return auditPrompt(
      { ...ref, canonicalHost: data.canonicalHost, pageCount: data.pageCount },
      issues,
      stoppedEarly,
    );
  };
  return (
    <CopyPromptButton
      build={build}
      variant={variant}
      size={size}
      // The page header's button is short so the header fits; its spoken
      // name says what it covers. A longer label speaks for itself.
      {...(label ? { label } : { ariaLabel: "Copy prompt for all issues" })}
      title="Copy a prompt for your AI coding agent to fix this audit's issues"
    />
  );
}
