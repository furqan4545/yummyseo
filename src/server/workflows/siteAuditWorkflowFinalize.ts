import type { WorkflowStep } from "cloudflare:workers";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { normalizeUrl } from "@/server/lib/audit/url-utils";
import { AuditRepository } from "@/server/features/audit/repositories/AuditRepository";
import { getAuditScratchpad } from "@/server/features/audit/AuditScratchpad";
import { AuditProgressKV } from "@/server/lib/audit/progress-kv";
import { runMultipageChecks } from "@/server/lib/audit/issues/multipage";
import type { DetectedIssue } from "@/server/lib/audit/issues/page-reporters";
import type { AuditConfig } from "@/server/lib/audit/types";
import { auditRefusalReason, AuditStatus } from "@/shared/audit-status";
import { CRAWL_STOP_ISSUE_TYPES } from "@/shared/audit-issues";
import { captureServerEvent } from "@/server/lib/posthog";
import type { CrawlPhaseResult } from "@/server/workflows/siteAuditWorkflowCrawl";
import { pgStep } from "@/server/workflows/pgStep";
import {
  DB_STEP,
  MULTIPAGE_CHECKS_STEP,
} from "@/server/workflows/auditStepConfigs";

/**
 * Issue types the finalize step derives from the whole crawl. Finalize
 * deletes them before writing them again, so a continued audit's report
 * replaces the earlier run's site-wide findings instead of adding to them.
 */
const FINALIZE_ISSUE_TYPES = [
  "duplicate-title",
  "duplicate-meta-description",
  "duplicate-content",
  "redirect-chain",
  "redirect-loop",
  "broken-internal-link",
  "orphan-page",
  ...CRAWL_STOP_ISSUE_TYPES,
] as const;

export async function finalizeAudit(args: {
  step: WorkflowStep;
  auditId: string;
  workflowInstanceId: string;
  billingCustomer: BillingCustomerContext;
  projectId: string;
  startUrl: string;
  config: AuditConfig;
  crawl: CrawlPhaseResult;
}) {
  const {
    step,
    auditId,
    workflowInstanceId,
    billingCustomer,
    projectId,
    startUrl,
    config,
    crawl,
  } = args;

  await pgStep(step, "multipage-checks", MULTIPAGE_CHECKS_STEP, async () => {
    await AuditRepository.updateAuditProgress(auditId, workflowInstanceId, {
      currentPhase: "finalizing",
    });

    // Integrity guard: pages are persisted inside crawl-chunk steps. If the
    // crawl claims pages but the DB has none, fail loudly instead of
    // completing with an empty audit.
    if (
      crawl.pagesCrawled > 0 &&
      !(await AuditRepository.hasPagesForAudit(auditId))
    ) {
      throw new Error(
        `Audit ${auditId}: crawl reported ${crawl.pagesCrawled} pages but none were persisted`,
      );
    }

    const checksStartedAt = Date.now();
    console.info("Audit finalization started", { auditId });
    const { issues, hasUnreadShells } = await runMultipageChecks({ auditId });
    console.info("Audit multipage checks completed", {
      auditId,
      durationMs: Date.now() - checksStartedAt,
      issueCount: issues.length,
    });
    const linksStartedAt = Date.now();
    const linkIssues = await runScratchpadLinkChecks(auditId, startUrl, {
      ...crawl,
      // Excluded pages are never read, so their links are unknown: a page
      // linked only from them would be reported as an orphan.
      completed:
        crawl.completed && !hasUnreadShells && !config.excludePaths?.length,
    });
    console.info("Audit link checks completed", {
      auditId,
      durationMs: Date.now() - linksStartedAt,
      issueCount: linkIssues.length,
    });
    issues.push(...linkIssues);
    if (crawl.stopIssue) {
      issues.push({ ...crawl.stopIssue, pageId: null, pageUrl: startUrl });
    }
    const persistStartedAt = Date.now();
    await AuditRepository.deleteIssuesOfTypes(auditId, FINALIZE_ISSUE_TYPES);
    await AuditRepository.insertIssues(auditId, issues);
    console.info("Audit finalization issues persisted", {
      auditId,
      durationMs: Date.now() - persistStartedAt,
      issueCount: issues.length,
    });
    return { issueCount: issues.length };
  });

  await pgStep(step, "finalize", DB_STEP, async () => {
    const pages = await AuditRepository.countPagesByFetchClass(auditId);
    // A site that turned the crawler away before it read a page leaves
    // nothing to report on, which "completed" would hide.
    const status = auditRefusalReason(pages)
      ? AuditStatus.Refused
      : AuditStatus.Completed;
    await AuditRepository.completeAudit(auditId, workflowInstanceId, {
      status,
      pagesCrawled: crawl.pagesCrawled,
      pagesTotal: crawl.pagesCrawled,
    });
    await captureServerEvent({
      distinctId: billingCustomer.userId,
      event: "site_audit:complete",
      organizationId: billingCustomer.organizationId,
      properties: {
        project_id: projectId,
        status,
        pages_crawled: crawl.pagesCrawled,
        pages_total: crawl.pagesCrawled,
        crawl_completed: crawl.completed,
        pages_blocked: pages.blocked,
        pages_rate_limited: pages.rate_limited,
        run_lighthouse: config.lighthouseStrategy !== "none",
      },
    });
    await AuditProgressKV.clear(auditId);
    // Crawl scratch state (frontier, links, mirror) is no longer needed,
    // unless the crawl stopped at its page limit or pages didn't load: then
    // the audit can be continued, or those pages retried, from it until the
    // scratchpad's cleanup alarm wipes it.
    if (
      crawl.stopIssue?.issueType !== "crawl-page-limit" &&
      pages.error + pages.rate_limited === 0
    ) {
      await getAuditScratchpad(auditId).destroy();
    }
  });
}

/**
 * The two finalize checks that need link edges run as SQL inside the
 * audit's scratchpad DO; map their rows onto DetectedIssue.
 */
async function runScratchpadLinkChecks(
  auditId: string,
  startUrl: string,
  crawl: CrawlPhaseResult,
): Promise<DetectedIssue[]> {
  const scratchpad = getAuditScratchpad(auditId);
  const { brokenLinks, orphanPages } = await scratchpad.runFinalizeChecks({
    // Page rows store normalized URLs; normalize the start URL the same way
    // so the orphan exclusion matches.
    startUrl: normalizeUrl(startUrl) ?? startUrl,
    // Orphan detection only makes sense when the crawl wasn't truncated.
    crawlCompleted: crawl.completed,
  });

  return [
    ...brokenLinks.map((row) => ({
      issueType: "broken-internal-link" as const,
      pageId: row.sourcePageId,
      pageUrl: row.sourceUrl,
      dedupeKey: row.targetUrl,
      details: { targetUrl: row.targetUrl, targetStatus: row.targetStatus },
    })),
    ...orphanPages.map((row) => ({
      issueType: "orphan-page" as const,
      pageId: row.pageId,
      pageUrl: row.url,
    })),
  ];
}
