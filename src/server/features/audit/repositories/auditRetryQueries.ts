/**
 * The pages a retry checks again: those that didn't load (a fetch error, or
 * still rate limited).
 */
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { auditIssues, auditPages } from "@/db/schema";
import type { PageFetchClass } from "@/shared/audit-fetch-class";

const FAILED_FETCH_CLASSES: PageFetchClass[] = ["error", "rate_limited"];

/** The URLs of an audit's pages that didn't load, which a retry checks again. */
export async function getFailedPageUrls(auditId: string) {
  const rows = await db
    .select({ url: auditPages.url })
    .from(auditPages)
    .where(
      and(
        eq(auditPages.auditId, auditId),
        inArray(auditPages.fetchClass, FAILED_FETCH_CLASSES),
      ),
    );
  return rows.map((row) => row.url);
}

/**
 * Removes the page issues of the pages that didn't load (a rate-limited page
 * has one), so checking them again writes only what they show now.
 */
export async function deleteFailedPageIssues(auditId: string) {
  await db.delete(auditIssues).where(
    and(
      eq(auditIssues.auditId, auditId),
      inArray(
        auditIssues.pageId,
        db
          .select({ id: auditPages.id })
          .from(auditPages)
          .where(
            and(
              eq(auditPages.auditId, auditId),
              inArray(auditPages.fetchClass, FAILED_FETCH_CLASSES),
            ),
          ),
      ),
    ),
  );
}
