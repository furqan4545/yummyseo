/**
 * The audit_ai_reports row of an audit: one per audit, written in place by
 * each generation. A generation is fenced by its start time (created_at), so
 * a run that a later one took over (after it stalled) can't write its result.
 * Callers check the audit's project first (AuditRepository.getAuditForProject).
 */
import { and, eq, isNull, lt, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditAiReports } from "@/db/schema";
import type { ErrorCode } from "@/shared/error-codes";

export type AuditAiReportRow = typeof auditAiReports.$inferSelect;

/** One generation of an audit's report, named by when it started. */
type Generation = { auditId: string; startedAt: string };

const isGeneration = ({ auditId, startedAt }: Generation) =>
  and(
    eq(auditAiReports.auditId, auditId),
    eq(auditAiReports.status, "generating"),
    eq(auditAiReports.createdAt, startedAt),
  );

async function get(auditId: string): Promise<AuditAiReportRow | null> {
  const [row] = await db
    .select()
    .from(auditAiReports)
    .where(eq(auditAiReports.auditId, auditId))
    .limit(1);
  return row ?? null;
}

/**
 * Starts a generation: inserts the audit's report row as "generating", or
 * takes over the row there. False when another generation is running (a
 * second click), unless it started before `staleBefore` and is taken to have
 * died. Without `regenerate` a row holding a report is left alone, so a
 * report that landed meanwhile is never paid for twice.
 */
async function claim(
  input: Generation & {
    userId: string;
    staleBefore: string;
    regenerate: boolean;
  },
) {
  const free = or(
    ne(auditAiReports.status, "generating"),
    lt(auditAiReports.createdAt, input.staleBefore),
  );
  const rows = await db
    .insert(auditAiReports)
    .values({
      id: crypto.randomUUID(),
      auditId: input.auditId,
      status: "generating",
      createdByUserId: input.userId,
      createdAt: input.startedAt,
    })
    .onConflictDoUpdate({
      target: auditAiReports.auditId,
      // The previous report stays until the new one is saved.
      set: {
        status: "generating",
        errorCode: null,
        createdByUserId: input.userId,
        createdAt: input.startedAt,
      },
      setWhere: input.regenerate
        ? free
        : and(free, isNull(auditAiReports.reportJson)),
    })
    .returning({ id: auditAiReports.id });
  return rows.length > 0;
}

/** Saves a generation's report. False when a later generation took over. */
async function saveReport(
  generation: Generation & {
    reportJson: string;
    model: string;
    auditCompletedAt: string | null;
    completedAt: string;
  },
) {
  const rows = await db
    .update(auditAiReports)
    .set({
      status: "ready",
      reportJson: generation.reportJson,
      model: generation.model,
      auditCompletedAt: generation.auditCompletedAt,
      completedAt: generation.completedAt,
      errorCode: null,
    })
    .where(isGeneration(generation))
    .returning({ id: auditAiReports.id });
  return rows.length > 0;
}

/**
 * Ends a generation that wrote nothing: the row shows its previous report
 * again when it has one, and is failed otherwise.
 */
async function fail(generation: Generation & { errorCode: ErrorCode }) {
  await db
    .update(auditAiReports)
    .set({
      status: sql`case when ${auditAiReports.reportJson} is null then 'failed' else 'ready' end`,
      errorCode: generation.errorCode,
    })
    .where(isGeneration(generation));
}

/**
 * Ends a generation that was refused before it ran (no credits), leaving no
 * trace: the row shows its previous report again, or goes away when it had
 * none, so the audit offers a new report once credits land.
 */
async function abandon(generation: Generation) {
  await db
    .delete(auditAiReports)
    .where(and(isGeneration(generation), isNull(auditAiReports.reportJson)));
  await db
    .update(auditAiReports)
    .set({ status: "ready" })
    .where(isGeneration(generation));
}

export const AuditAiReportRepository = {
  get,
  claim,
  saveReport,
  fail,
  abandon,
} as const;
