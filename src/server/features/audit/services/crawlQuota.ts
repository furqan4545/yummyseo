import { AuditRepository } from "@/server/features/audit/repositories/AuditRepository";
import {
  AUDIT_LIMITS,
  type AuditLimitTier,
} from "@/server/features/audit/services/audit-capacity";
import { parseAuditConfig, type AuditConfig } from "@/server/lib/audit/types";
import { AppError } from "@/server/lib/errors";
import {
  crawlQuotaMonthStart,
  crawlQuotaResetsAt,
  formatCrawlQuotaReset,
} from "@/shared/audit-limits";
import { AuditStatus } from "@/shared/audit-status";

/**
 * The monthly page quota of guests and free organizations: pages crawled
 * this calendar month (UTC) across the organization's audits. An audit counts
 * in the month it was started, or last continued or retried in, less the
 * pages it crawled in an earlier month. A running audit holds its whole page
 * limit until it ends, so audits started side by side can't each take what's
 * left. Automatic continuations are the same audit, and a retry checks pages
 * already counted again, so neither counts a page twice. Null for tiers
 * without a quota.
 */
async function measureCrawlQuota(
  organizationId: string,
  limitTier: AuditLimitTier,
) {
  const limit = AUDIT_LIMITS[limitTier].monthlyCrawlPages;
  if (!Number.isFinite(limit)) return null;
  const now = new Date();
  const audits = await AuditRepository.getAuditsStartedSince(
    organizationId,
    crawlQuotaMonthStart(now),
  );
  let used = 0;
  let held = 0;
  for (const audit of audits) {
    const config = parseAuditConfig(audit.config);
    const earlier = config?.pagesFromEarlierMonths ?? 0;
    const crawled = Math.max(0, audit.pagesCrawled - earlier);
    used += crawled;
    held +=
      audit.status === AuditStatus.Running
        ? Math.max(crawled, (config?.maxPages ?? 0) - earlier)
        : crawled;
  }
  // Negative when audits started side by side took more than was left.
  return { limit, used, left: limit - held, resetsAt: crawlQuotaResetsAt(now) };
}

/** The organization's quota as the app shows it, or null without one. */
export async function getCrawlQuota(
  organizationId: string,
  limitTier: AuditLimitTier,
) {
  const quota = await measureCrawlQuota(organizationId, limitTier);
  if (!quota) return null;
  return {
    limit: quota.limit,
    used: quota.used,
    remaining: Math.max(0, quota.left),
    resetsAt: quota.resetsAt.toISOString(),
  };
}

/**
 * An audit's page limit cut to the pages left this month, before its run
 * starts. `alreadyCrawled` are the audit's own pages a continued crawl won't
 * fetch again. Refuses when no pages are left.
 */
export async function clampToCrawlQuota(
  organizationId: string,
  limitTier: AuditLimitTier,
  maxPages: number,
  alreadyCrawled = 0,
) {
  const quota = await measureCrawlQuota(organizationId, limitTier);
  if (!quota) return maxPages;
  if (quota.left <= 0) throw quotaExceeded(quota.limit, quota.resetsAt);
  return Math.min(maxPages, alreadyCrawled + quota.left);
}

/**
 * Read after the audit's row is running (see startAudit): audits started
 * side by side all passed clampToCrawlQuota, and those that took more than
 * the month had left roll back.
 */
export async function assertCrawlQuota(
  organizationId: string,
  limitTier: AuditLimitTier,
) {
  const quota = await measureCrawlQuota(organizationId, limitTier);
  if (quota && quota.left < 0) {
    throw quotaExceeded(quota.limit, quota.resetsAt);
  }
}

/**
 * For a finished audit about to crawl again: the pages it crawled before
 * this month, which counted toward their own month's quota.
 */
export function pagesFromEarlierMonths(
  audit: { startedAt: string; pagesCrawled: number },
  config: AuditConfig,
) {
  // D1's default timestamps ("YYYY-MM-DD HH:MM:SS") are UTC without the T/Z.
  const startedAt = Date.parse(
    audit.startedAt.includes("T")
      ? audit.startedAt
      : `${audit.startedAt.replace(" ", "T")}Z`,
  );
  return startedAt < crawlQuotaMonthStart(new Date()).getTime()
    ? audit.pagesCrawled
    : config.pagesFromEarlierMonths;
}

function quotaExceeded(limit: number, resetsAt: Date) {
  return new AppError(
    "CRAWL_QUOTA_EXCEEDED",
    `This organization has crawled its ${limit} free pages for this month. They reset ${formatCrawlQuotaReset(resetsAt)} (UTC).`,
  );
}
