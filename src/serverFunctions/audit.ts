import { isAuditRenderingAllowed } from "@/server/lib/audit/rendering-policy";
import { CrawlerCredentialService } from "@/server/features/audit/services/CrawlerCredentialService";
import { createServerFn } from "@tanstack/react-start";
import { waitUntil } from "cloudflare:workers";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { AuditService } from "@/server/features/audit/services/AuditService";
import { AuditResultsService } from "@/server/features/audit/services/AuditResultsService";
import { AuditAiPageReviewService } from "@/server/features/audit/services/AuditAiPageReviewService";
import { AuditAiPreviewService } from "@/server/features/audit/services/AuditAiPreviewService";
import { AuditAiReportService } from "@/server/features/audit/services/AuditAiReportService";
import { captureServerEvent } from "@/server/lib/posthog";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  continueAuditSchema,
  deleteAuditSchema,
  generateAuditAiReportSchema,
  getAuditAiReportSchema,
  getAuditHistorySchema,
  getAuditIssuesSchema,
  getAuditPagesByHealthSchema,
  getAuditPagesSchema,
  getAuditPageReviewsSchema,
  getAuditProblemPagesSchema,
  startAuditPageReviewSchema,
  getAuditSummarySchema,
  getAuditStatusSchema,
  getCrawlProgressSchema,
  startAuditSchema,
} from "@/types/schemas/audit";

export const startAudit = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(startAuditSchema)
  .handler(async ({ data, context }) => {
    const limitTier = await AuditService.resolveAuditLimitTier(context);
    // The dashboard's scan button always asks for rendering; installs with no
    // renderer (Docker without a Context key) crawl without it instead of
    // failing. The launch form only offers rendering where it's available.
    const renderJavaScript =
      data.renderJavaScript && (await isAuditRenderingAllowed());

    const result = await AuditService.startAudit({
      actorUserId: context.userId,
      billingCustomer: context,
      projectId: context.projectId,
      startUrl: data.startUrl,
      maxPages: data.maxPages,
      lighthouseStrategy: data.lighthouseStrategy,
      limitTier,
      renderJavaScript,
      excludePaths: data.excludePaths,
    });

    waitUntil(
      captureServerEvent({
        distinctId: context.userId,
        event: "site_audit:start",
        organizationId: context.organizationId,
        properties: {
          project_id: context.projectId,
          max_pages: data.maxPages,
          run_lighthouse: data.lighthouseStrategy !== "none",
          plan_tier: limitTier,
        },
      }),
    );

    return result;
  });

export const continueAudit = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(continueAuditSchema)
  .handler(async ({ data, context }) => {
    const limitTier = await AuditService.resolveAuditLimitTier(context);
    const result = await AuditService.continueAudit({
      billingCustomer: context,
      projectId: context.projectId,
      auditId: data.auditId,
      maxPages: data.maxPages,
      limitTier,
    });
    waitUntil(
      captureServerEvent({
        distinctId: context.userId,
        event: "site_audit:start",
        organizationId: context.organizationId,
        properties: {
          project_id: context.projectId,
          max_pages: data.maxPages,
          plan_tier: limitTier,
          source: "continue",
        },
      }),
    );
    return result;
  });

/**
 * Checks a finished audit's pages that didn't load again, free, and rebuilds
 * its report. Refused while it runs, or once its crawl is no longer kept.
 */
export const retryFailedAuditPages = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getAuditSummarySchema)
  .handler(async ({ data, context }) => {
    const limitTier = await AuditService.resolveAuditLimitTier(context);
    const result = await AuditService.retryFailedPages({
      billingCustomer: context,
      projectId: context.projectId,
      auditId: data.auditId,
      limitTier,
    });
    waitUntil(
      captureServerEvent({
        distinctId: context.userId,
        event: "site_audit:start",
        organizationId: context.organizationId,
        properties: {
          project_id: context.projectId,
          plan_tier: limitTier,
          pages_retried: result.pages,
          source: "retry_failed",
        },
      }),
    );
    return result;
  });

/**
 * The organization's free pages this month: used, left and when they reset.
 * Null on plans without a monthly quota.
 */
export const getCrawlQuota = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getAuditHistorySchema)
  .handler(async ({ context }) =>
    AuditService.getCrawlQuota(
      context.organizationId,
      await AuditService.resolveAuditLimitTier(context),
    ),
  );

/** The URLs a page-limited audit found but didn't crawl (first 200). */
export const getAuditUncrawled = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getAuditSummarySchema)
  .handler(async ({ data, context }) => {
    return AuditService.getUncrawled(data.auditId, context.projectId, 200);
  });

export const getAuditStatus = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getAuditStatusSchema)
  .handler(async ({ data, context }) => {
    return AuditService.getStatus(data.auditId, context.projectId);
  });

export const getAuditSummary = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getAuditSummarySchema)
  .handler(async ({ data, context }) => {
    return AuditResultsService.getSummary(data.auditId, context.projectId);
  });

export const getAuditPages = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getAuditPagesSchema)
  .handler(async ({ data, context }) => {
    const { projectId: _projectId, ...input } = data;
    return AuditResultsService.getPages(input, context.projectId);
  });

/** The report's page list: each page with its health and issue types. */
export const getAuditPagesByHealth = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getAuditPagesByHealthSchema)
  .handler(async ({ data, context }) => {
    const { projectId: _projectId, ...input } = data;
    return AuditResultsService.getPagesByHealth(input, context.projectId);
  });

/** Every page a whole-site AI analysis covers, with what it found. */
export const getAuditPageReviews = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getAuditPageReviewsSchema)
  .handler(async ({ data, context }) =>
    AuditAiPageReviewService.list(data.auditId, context.projectId),
  );

/**
 * Starts the whole-site AI analysis of every page not reviewed yet with the
 * chosen model (paid on hosted, per page reviewed). It runs on the server;
 * getAuditPageReviews shows its progress.
 */
export const startAuditPageReview = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(startAuditPageReviewSchema)
  .handler(async ({ data, context }) =>
    AuditAiPageReviewService.start({ auditId: data.auditId }, context),
  );

/**
 * Starts a finished audit's free AI check (a few pages, never charged) when
 * none of its pages has been reviewed yet, guests included. Safe to call
 * again: it starts once per audit, and says whether this call started it.
 */
export const startAuditAiPreview = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(startAuditPageReviewSchema)
  .handler(async ({ data, context }) =>
    AuditAiPreviewService.start({ auditId: data.auditId }, context),
  );

/** The visual report's pages: the worst ones, with their text and issues. */
export const getAuditProblemPages = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getAuditProblemPagesSchema)
  .handler(async ({ data, context }) =>
    AuditResultsService.getProblemPages(data.auditId, context.projectId),
  );

export const getAuditIssues = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getAuditIssuesSchema)
  .handler(async ({ data, context }) => {
    const { projectId: _projectId, ...input } = data;
    return AuditResultsService.getIssues(input, context.projectId);
  });

export const getAuditHistory = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getAuditHistorySchema)
  .handler(async ({ context }) => {
    return AuditService.getHistory(context.projectId);
  });

export const getCrawlProgress = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getCrawlProgressSchema)
  .handler(async ({ data, context }) => {
    return AuditService.getCrawlProgress(data.auditId, context.projectId);
  });

export const deleteAudit = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(deleteAuditSchema)
  .handler(async ({ data, context }) => {
    // Deleting audits frees the org's free-plan capacity ceiling (a SUM over
    // audit rows), so it gets the same destructive-action gate as archiving.
    requireOrgPermission(context, { project: ["delete"] });
    await AuditService.remove(data.auditId, context.projectId);
    return { success: true };
  });

export const getAuditCapabilities = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getAuditHistorySchema)
  .handler(async () => ({
    canRenderJavaScript: await isAuditRenderingAllowed(),
    // Saving and replaying Shopify crawler access needs the optional
    // CRAWLER_ACCESS_SECRET.
    canStoreCrawlerAccess: await CrawlerCredentialService.hasEncryptionKey(),
  }));

/** The audit's AI report and where it stands. Reading it never charges. */
export const getAuditAiReport = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getAuditAiReportSchema)
  .handler(async ({ data, context }) => {
    return AuditAiReportService.get(data.auditId, context.projectId);
  });

/**
 * Writes the audit's AI report and waits for it (up to about 150 s). Returns
 * a ready report as is unless `regenerate`; on hosted, a new report costs
 * the chosen model's AI pages, taken only when it is saved.
 */
export const generateAuditAiReport = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(generateAuditAiReportSchema)
  .handler(async ({ data, context }) => {
    return AuditAiReportService.generate(
      { auditId: data.auditId, regenerate: data.regenerate, model: data.model },
      context,
    );
  });
