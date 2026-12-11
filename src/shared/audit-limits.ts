// Per-audit page bounds. Shared so the launch form, the input schema, and the
// server-side tier gate all read the same numbers and can't drift apart.
export const MIN_AUDIT_PAGES = 10;
export const DEFAULT_AUDIT_PAGES = 200;
export const FREE_MAX_AUDIT_PAGES = 500;
// A guest (someone who audited their site before signing in) gets a small
// audit: enough to see what's wrong, and signing in raises it to the free
// plan's limit.
export const GUEST_MAX_AUDIT_PAGES = 100;
export const PAID_MAX_AUDIT_PAGES = 10_000;
// A hosted rendered audit's credit hold is an Autumn lock, which lasts at most
// 24 hours. Its crawl stops after this long, so the audit still settles
// against the lock with time to spare for Lighthouse and finalization.
export const RENDERED_CRAWL_TIME_LIMIT_HOURS = 22;

// Pages a guest or free organization may crawl per calendar month (UTC),
// across all its audits. An audit's page limit is cut to what is left.
export const FREE_MONTHLY_CRAWL_PAGES = 300;

/** The start of the calendar month (UTC) `now` is in: where its quota begins. */
export function crawlQuotaMonthStart(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** When the monthly crawl quota resets: the 1st of the next month, UTC. */
export function crawlQuotaResetsAt(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

/** "January 1", the day the quota resets, as people read it. */
export function formatCrawlQuotaReset(resetsAt: Date) {
  return resetsAt.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}
