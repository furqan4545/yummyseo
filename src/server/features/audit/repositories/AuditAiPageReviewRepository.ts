/**
 * The audit_ai_page_reviews rows of an audit: one row per page URL a
 * whole-site analysis includes, from queued to its review, replaced when the
 * page is reviewed again. created_at is the row's last change. Callers check
 * the audit's project first (AuditRepository.getAuditForProject).
 */
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  lt,
  sql,
} from "drizzle-orm";
import { db } from "@/db";
import { auditAiPageReviews, auditIssues, auditPages } from "@/db/schema";
import { PAGE_REVIEW_MAX_PAGES } from "@/shared/audit-ai-page-review";

/** Pages with text to review: loaded fine, as HTML with words on it. */
const reviewable = (auditId: string) =>
  and(
    eq(auditPages.auditId, auditId),
    gte(auditPages.statusCode, 200),
    lt(auditPages.statusCode, 300),
    eq(auditPages.fetchClass, "ok"),
    gt(auditPages.wordCount, 0),
  );

/** Every page a whole-site analysis covers, with its review when it has one. */
async function listPages(auditId: string) {
  return db
    .select({
      url: auditPages.url,
      title: auditPages.title,
      metaDescription: auditPages.metaDescription,
      status: auditAiPageReviews.status,
      changedAt: auditAiPageReviews.createdAt,
      reviewJson: auditAiPageReviews.reviewJson,
      model: auditAiPageReviews.model,
      errorCode: auditAiPageReviews.errorCode,
    })
    .from(auditPages)
    .leftJoin(
      auditAiPageReviews,
      and(
        eq(auditAiPageReviews.auditId, auditPages.auditId),
        eq(auditAiPageReviews.pageUrl, auditPages.url),
      ),
    )
    .where(reviewable(auditId))
    .orderBy(asc(auditPages.url))
    .limit(PAGE_REVIEW_MAX_PAGES);
}

/** The pages among `urls` that this audit crawled and can be reviewed. */
async function getPages(auditId: string, urls: string[]) {
  if (urls.length === 0) return [];
  return db
    .select({
      url: auditPages.url,
      title: auditPages.title,
      metaDescription: auditPages.metaDescription,
    })
    .from(auditPages)
    .where(and(reviewable(auditId), inArray(auditPages.url, urls)));
}

/** Writes each page's review, replacing an earlier one. */
async function save(
  auditId: string,
  rows: {
    pageUrl: string;
    status: "ready" | "failed";
    reviewJson: string | null;
    model: string | null;
    errorCode: string | null;
  }[],
) {
  const createdAt = new Date().toISOString();
  for (const row of rows) {
    await db
      .insert(auditAiPageReviews)
      .values({ id: crypto.randomUUID(), auditId, createdAt, ...row })
      .onConflictDoUpdate({
        target: [auditAiPageReviews.auditId, auditAiPageReviews.pageUrl],
        set: {
          status: row.status,
          reviewJson: row.reviewJson,
          model: row.model,
          errorCode: row.errorCode,
          createdAt,
        },
      });
  }
}

/** Puts pages in line for a run, clearing what an earlier run left. */
async function queue(auditId: string, urls: string[], model: string) {
  const createdAt = new Date().toISOString();
  for (const pageUrl of urls) {
    const row = {
      status: "queued" as const,
      reviewJson: null,
      model,
      errorCode: null,
      createdAt,
    };
    await db
      .insert(auditAiPageReviews)
      .values({ id: crypto.randomUUID(), auditId, pageUrl, ...row })
      .onConflictDoUpdate({
        target: [auditAiPageReviews.auditId, auditAiPageReviews.pageUrl],
        set: row,
      });
  }
}

/**
 * Queues the free check's pages, only while the audit has no review rows at
 * all: the start page first, then the pages with the most issues, up to
 * `limit`. Returns the pages this call queued. The pick is the same for every
 * call, and the (audit, page) unique index takes each page once, so two calls
 * at the same moment queue `limit` pages between them, never more.
 */
async function queuePreview(
  auditId: string,
  input: { startUrls: string[]; limit: number; model: string },
) {
  const [existing] = await db
    .select({ id: auditAiPageReviews.id })
    .from(auditAiPageReviews)
    .where(eq(auditAiPageReviews.auditId, auditId))
    .limit(1);
  if (existing) return [];
  const issues = count(auditIssues.id);
  const picks = await db
    .select({ url: auditPages.url })
    .from(auditPages)
    .leftJoin(auditIssues, eq(auditIssues.pageId, auditPages.id))
    .where(reviewable(auditId))
    // Grouped by the primary key, so its other columns can be read.
    .groupBy(auditPages.id)
    .orderBy(
      sql`case when ${auditPages.crawlDepth} = 0 or ${inArray(auditPages.url, input.startUrls)} then 0 else 1 end`,
      desc(issues),
      asc(auditPages.url),
    )
    .limit(input.limit);
  if (picks.length === 0) return [];
  const createdAt = new Date().toISOString();
  const queued = await db
    .insert(auditAiPageReviews)
    .values(
      picks.map((pick) => ({
        id: crypto.randomUUID(),
        auditId,
        pageUrl: pick.url,
        status: "queued" as const,
        model: input.model,
        createdAt,
      })),
    )
    .onConflictDoNothing({
      target: [auditAiPageReviews.auditId, auditAiPageReviews.pageUrl],
    })
    .returning({ pageUrl: auditAiPageReviews.pageUrl });
  return queued.map((row) => row.pageUrl);
}

/** The audit's pages waiting their turn, in a stable order. */
async function queuedUrls(auditId: string) {
  const rows = await db
    .select({ pageUrl: auditAiPageReviews.pageUrl })
    .from(auditAiPageReviews)
    .where(
      and(
        eq(auditAiPageReviews.auditId, auditId),
        eq(auditAiPageReviews.status, "queued"),
      ),
    )
    .orderBy(asc(auditAiPageReviews.pageUrl));
  return rows.map((row) => row.pageUrl);
}

/**
 * Marks the queued pages among `urls` as being reviewed and returns them. A
 * page is claimed once, so two runs never review (or charge) it twice.
 */
async function claim(auditId: string, urls: string[]) {
  if (urls.length === 0) return [];
  const rows = await db
    .update(auditAiPageReviews)
    .set({ status: "running", createdAt: new Date().toISOString() })
    .where(
      and(
        eq(auditAiPageReviews.auditId, auditId),
        inArray(auditAiPageReviews.pageUrl, urls),
        eq(auditAiPageReviews.status, "queued"),
      ),
    )
    .returning({ pageUrl: auditAiPageReviews.pageUrl });
  return rows.map((row) => row.pageUrl);
}

/** Fails the pages among `urls` that a run left queued or half done. */
async function failUnfinished(
  auditId: string,
  urls: string[],
  errorCode: string,
) {
  if (urls.length === 0) return;
  await db
    .update(auditAiPageReviews)
    .set({ status: "failed", errorCode, createdAt: new Date().toISOString() })
    .where(
      and(
        eq(auditAiPageReviews.auditId, auditId),
        inArray(auditAiPageReviews.pageUrl, urls),
        inArray(auditAiPageReviews.status, ["queued", "running"]),
      ),
    );
}

export const AuditAiPageReviewRepository = {
  listPages,
  getPages,
  save,
  queue,
  queuePreview,
  queuedUrls,
  claim,
  failUnfinished,
} as const;
