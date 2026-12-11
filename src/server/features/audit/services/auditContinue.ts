import { env } from "cloudflare:workers";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { AuditRepository } from "@/server/features/audit/repositories/AuditRepository";
import {
  CrawlerCredentialService,
  type SealedCrawlerAccess,
} from "@/server/features/audit/services/CrawlerCredentialService";
import {
  AUDIT_LIMITS,
  clampAuditMaxPages,
  type AuditLimitTier,
} from "@/server/features/audit/services/audit-capacity";
import { assertAuditCapacity } from "@/server/features/audit/services/auditCapacityCheck";
import {
  assertCrawlQuota,
  clampToCrawlQuota,
  pagesFromEarlierMonths,
} from "@/server/features/audit/services/crawlQuota";
import {
  lockRenderingCredits,
  releaseRenderingLocks,
  type RenderingLock,
} from "@/server/lib/audit/rendering-billing";
import {
  auditRenderingUnavailableMessage,
  isAuditRenderingAllowed,
} from "@/server/lib/audit/rendering-policy";
import { parseAuditConfig, type AuditConfig } from "@/server/lib/audit/types";
import { AppError } from "@/server/lib/errors";
import { startWorkflow } from "@/server/lib/startWorkflow";
import { MIN_AUDIT_PAGES } from "@/shared/audit-limits";
import { AuditStatus } from "@/shared/audit-status";

/**
 * Continues an audit that stopped with URLs left (at its page limit, or a
 * failed run that kept its crawl), on the same audit: the crawl takes the
 * URLs it found but didn't visit, up to the new limit. Pages it already
 * crawled aren't crawled again; the site-wide checks run again over every
 * page.
 */
export async function continueAudit(input: {
  billingCustomer: BillingCustomerContext;
  projectId: string;
  auditId: string;
  maxPages: number;
  limitTier: AuditLimitTier;
}) {
  const audit = await AuditRepository.getAuditForProject(
    input.auditId,
    input.projectId,
  );
  if (!audit) {
    throw new AppError("NOT_FOUND", "Audit not found in this project.");
  }
  const config = parseAuditConfig(audit.config);
  if (!isContinuableStatus(audit.status) || !config) {
    throw new AppError("CONFLICT", "Only a finished audit can be continued.");
  }
  const organizationId = input.billingCustomer.organizationId;
  const limits = AUDIT_LIMITS[input.limitTier];
  const requestedPages = clampAuditMaxPages(input.maxPages);
  if (requestedPages > limits.maxPagesPerAudit) {
    throw new AppError("AUDIT_PAGE_LIMIT_EXCEEDED");
  }
  if (requestedPages <= audit.pagesCrawled) {
    throw new AppError(
      "VALIDATION_ERROR",
      `This audit already checked ${audit.pagesCrawled} pages. Choose a higher number to continue.`,
    );
  }
  const frontier = await env.AUDIT_ENGINE.listUncrawledUrls(audit.id, 0);
  if (frontier.attempted === 0 || frontier.pending === 0) {
    throw new AppError(
      "CONFLICT",
      "This audit can't be continued any more. Start it again to check the whole site.",
    );
  }
  // Only the pages past those it already checked come out of the month's.
  const maxPages = await clampToCrawlQuota(
    organizationId,
    input.limitTier,
    requestedPages,
    audit.pagesCrawled,
  );
  if (config.renderJavaScript && !(await isAuditRenderingAllowed())) {
    throw new AppError(
      "AUDIT_RENDERING_UNAVAILABLE",
      await auditRenderingUnavailableMessage(),
    );
  }
  const credential = await CrawlerCredentialService.resolveCrawlerAccess(
    organizationId,
    input.projectId,
    new URL(audit.startUrl).hostname,
  );
  // A failed audit that never finished hasn't run its Lighthouse checks
  // (unless it died during them); one that finished has, so they aren't
  // paid for twice.
  const finishedBefore = hasFinishedBefore(audit, config);
  const runLighthouse =
    !finishedBefore &&
    config.lighthouseStrategy !== "none" &&
    audit.lighthouseCompleted + audit.lighthouseFailed === 0;
  const continued: AuditConfig = {
    ...config,
    maxPages,
    crawlerCredentialId: credential?.id,
    ...(finishedBefore && { continuedAfterFinish: true }),
    pagesFromEarlierMonths: pagesFromEarlierMonths(audit, config),
  };
  await reopenAndStart(audit, input, {
    config: continued,
    pagesTotal: maxPages,
    access: credential?.sealed,
    lighthouseOnContinue: runLighthouse,
    prepare: async () => {
      await assertAuditCapacity(organizationId, limits);
      await assertCrawlQuota(organizationId, input.limitTier);
      if (!continued.renderJavaScript) return [];
      return lockRenderingCredits({
        customer: input.billingCustomer,
        auditId: audit.id,
        // The same floor a first run has: a hold for one or two pages is
        // smaller than the crawl's own check for one rendered page, which
        // would stop it at once as out of credits.
        maxPages: Math.max(maxPages - audit.pagesCrawled, MIN_AUDIT_PAGES),
      });
    },
  });
  return { auditId: audit.id };
}

/**
 * Checks a finished audit's pages that didn't load (a fetch error, or still
 * rate limited) again, on the same audit: they go back to its kept crawl,
 * a continued run fetches only them, and the report is rebuilt. Free: they
 * already counted toward the month's pages, and it renders nothing.
 */
export async function retryFailedPages(input: {
  billingCustomer: BillingCustomerContext;
  projectId: string;
  auditId: string;
  limitTier: AuditLimitTier;
}) {
  const audit = await AuditRepository.getAuditForProject(
    input.auditId,
    input.projectId,
  );
  if (!audit) {
    throw new AppError("NOT_FOUND", "Audit not found in this project.");
  }
  const config = parseAuditConfig(audit.config);
  if (audit.status === AuditStatus.Running || !config) {
    throw new AppError("CONFLICT", "This audit is still running.");
  }
  // Rendering them again would spend credits.
  if (config.renderJavaScript) {
    throw new AppError(
      "CONFLICT",
      "Pages of an audit that rendered JavaScript can't be retried. Run the audit again to check them.",
    );
  }
  const pages = await AuditRepository.countPagesByFetchClass(audit.id);
  const failed = pages.error + pages.rate_limited;
  if (failed === 0) {
    throw new AppError("CONFLICT", "Every page of this audit loaded.");
  }
  const frontier = await env.AUDIT_ENGINE.listUncrawledUrls(audit.id, 0);
  if (frontier.seen === 0) {
    throw new AppError(
      "CONFLICT",
      "This audit's crawl is no longer kept, so its pages can't be retried. Run the audit again to check them.",
    );
  }
  // A retry fetches only the failed pages; the ones it never reached are
  // Continue's.
  if (frontier.pending > 0) {
    throw new AppError(
      "CONFLICT",
      "This audit has pages it didn't reach. Continue it to check them first.",
    );
  }
  const organizationId = input.billingCustomer.organizationId;
  const credential = await CrawlerCredentialService.resolveCrawlerAccess(
    organizationId,
    input.projectId,
    new URL(audit.startUrl).hostname,
  );
  await reopenAndStart(audit, input, {
    config: {
      ...config,
      crawlerCredentialId: credential?.id,
      ...(hasFinishedBefore(audit, config) && { continuedAfterFinish: true }),
      pagesFromEarlierMonths: pagesFromEarlierMonths(audit, config),
    },
    pagesTotal: audit.pagesCrawled,
    access: credential?.sealed,
    retryFailed: true,
    prepare: async () => {
      await assertAuditCapacity(organizationId, AUDIT_LIMITS[input.limitTier]);
      return [];
    },
  });
  return { auditId: audit.id, pages: failed };
}

type AuditRow = NonNullable<
  Awaited<ReturnType<typeof AuditRepository.getAuditForProject>>
>;

/** Its Lighthouse checks and first-audit email belong to that finish. */
function hasFinishedBefore(audit: AuditRow, config: AuditConfig) {
  return (
    config.continuedAfterFinish === true || audit.status !== AuditStatus.Failed
  );
}

/**
 * Puts a finished audit back to running and starts the workflow run that
 * crawls it again, or puts it back as it was if that run can't start.
 * `prepare` runs once the audit is running again, so the org's limits count
 * it, and returns any rendering credits it held for the run.
 */
async function reopenAndStart(
  audit: AuditRow,
  input: { billingCustomer: BillingCustomerContext; projectId: string },
  run: {
    config: AuditConfig;
    pagesTotal: number;
    access?: SealedCrawlerAccess;
    lighthouseOnContinue?: boolean;
    retryFailed?: boolean;
    prepare: () => Promise<RenderingLock[]>;
  },
) {
  const workflowInstanceId = crypto.randomUUID();
  const reopened = await AuditRepository.reopenAuditToContinue(
    audit.id,
    input.projectId,
    { workflowInstanceId, config: run.config, pagesTotal: run.pagesTotal },
  );
  if (!reopened) {
    throw new AppError("CONFLICT", "This audit is already running.");
  }

  let renderLocks: RenderingLock[] = [];
  try {
    renderLocks = await run.prepare();
    await startWorkflow(
      env.SITE_AUDIT_WORKFLOW,
      {
        id: workflowInstanceId,
        params: {
          auditId: audit.id,
          billingCustomer: {
            userId: input.billingCustomer.userId,
            userEmail: input.billingCustomer.userEmail,
            organizationId: input.billingCustomer.organizationId,
            projectId: input.billingCustomer.projectId,
          },
          projectId: input.projectId,
          startUrl: audit.startUrl,
          config: run.config,
          access: run.access,
          renderLocks,
          continued: true,
          lighthouseOnContinue: run.lighthouseOnContinue ?? false,
          retryFailed: run.retryFailed,
        },
      },
      "site audit",
    );
  } catch (error) {
    try {
      await (await env.SITE_AUDIT_WORKFLOW.get(workflowInstanceId)).terminate();
    } catch {
      // The workflow may never have been created, or may already be gone.
    }
    await releaseRenderingLocks(renderLocks);
    await AuditRepository.restoreAuditAfterFailedContinue(audit.id, {
      status: audit.status,
      workflowInstanceId: audit.workflowInstanceId,
      config: audit.config,
      pagesTotal: audit.pagesTotal,
      currentPhase: audit.currentPhase,
      errorCode: audit.errorCode,
      errorDetail: audit.errorDetail,
      failedPhase: audit.failedPhase,
      startedAt: audit.startedAt,
      completedAt: audit.completedAt,
    });
    throw error;
  }
}

/**
 * A completed audit that stopped at its page limit can be continued, and so
 * can a failed one (often a continued run that died): either way the crawl
 * picks up from the URLs its kept frontier still holds.
 */
function isContinuableStatus(status: AuditStatus) {
  return status === AuditStatus.Completed || status === AuditStatus.Failed;
}

/**
 * Up to `limit` URLs an audit found but didn't crawl, while its crawl is
 * still kept (7 days from the start, or until it's continued to the end; an
 * audit with pages that didn't load keeps it for a retry). `continuable` is
 * false once nothing is left or the crawl is gone; `kept` says whether it is.
 */
export async function getUncrawled(
  auditId: string,
  projectId: string,
  limit: number,
) {
  const audit = await AuditRepository.getAuditForProject(auditId, projectId);
  if (!audit) throw new AppError("NOT_FOUND");
  const frontier = await env.AUDIT_ENGINE.listUncrawledUrls(auditId, limit);
  return {
    pending: frontier.pending,
    found: frontier.seen,
    continuable:
      isContinuableStatus(audit.status) &&
      frontier.attempted > 0 &&
      frontier.pending > 0,
    kept: frontier.seen > 0,
    urls: frontier.urls,
  };
}
