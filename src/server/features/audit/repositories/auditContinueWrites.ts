/**
 * Writes for continuing an audit that stopped early: the same audit row goes
 * back to running, and back to how it was if the continued crawl can't start.
 * A run out of subrequests hands the running audit to the run after it.
 */
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { getDatabaseProvider } from "@/db/provider";
import { audits } from "@/db/schema";
import type { AuditConfig } from "@/server/lib/audit/types";
import { AuditStatus } from "@/shared/audit-status";

/**
 * Puts a finished audit back to running for a continued crawl, or to check
 * its failed pages again. False when it's running already (a second click)
 * or gone.
 */
export async function reopenAuditToContinue(
  auditId: string,
  projectId: string,
  data: { workflowInstanceId: string; config: AuditConfig; pagesTotal: number },
) {
  const rows = await db
    .update(audits)
    .set({
      status: AuditStatus.Running,
      workflowInstanceId: data.workflowInstanceId,
      config: JSON.stringify(data.config),
      pagesTotal: data.pagesTotal,
      currentPhase: "crawling",
      errorCode: null,
      errorDetail: null,
      failedPhase: null,
      // In the column's own format: the watchdog compares it as text.
      startedAt: nowTimestamp(),
      completedAt: null,
    })
    .where(
      and(
        eq(audits.id, auditId),
        eq(audits.projectId, projectId),
        inArray(audits.status, [
          AuditStatus.Completed,
          AuditStatus.Refused,
          AuditStatus.Failed,
        ]),
      ),
    )
    .returning({ id: audits.id });
  return rows.length > 0;
}

/** Undoes reopenAuditToContinue when the continued crawl couldn't start. */
export async function restoreAuditAfterFailedContinue(
  auditId: string,
  previous: Pick<
    typeof audits.$inferSelect,
    | "status"
    | "workflowInstanceId"
    | "config"
    | "pagesTotal"
    | "currentPhase"
    | "errorCode"
    | "errorDetail"
    | "failedPhase"
    | "startedAt"
    | "completedAt"
  >,
) {
  await db.update(audits).set(previous).where(eq(audits.id, auditId));
}

/**
 * Hands a running audit to the workflow run that continues it, so that run's
 * writes are the ones accepted from now on. A no-op once handed over.
 */
export async function handOffAudit(
  auditId: string,
  fromInstanceId: string,
  toInstanceId: string,
) {
  await db
    .update(audits)
    .set({ workflowInstanceId: toInstanceId })
    .where(
      and(
        eq(audits.id, auditId),
        eq(audits.workflowInstanceId, fromInstanceId),
        eq(audits.status, AuditStatus.Running),
      ),
    );
}

function nowTimestamp() {
  const iso = new Date().toISOString();
  return getDatabaseProvider() === "postgres"
    ? iso
    : iso.slice(0, 19).replace("T", " ");
}
