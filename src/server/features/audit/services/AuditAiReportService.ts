/**
 * The AI report of a finished audit: one OpenRouter call over a bounded
 * summary of the audit, with the model the person picked, sold at that
 * model's price in AI pages on hosted. The report row is claimed before any
 * pages are reserved, so a double click can't pay twice, and the pages are
 * reserved when the person asks, so a shortfall shows at once. The model
 * call runs in the background job (AuditAiWorkflow), so a reload or a closed
 * tab loses nothing; the pages are settled once the report is saved and
 * given back on any failure, so a failed report is free.
 */
import { generateText, Output } from "ai";
import { env } from "cloudflare:workers";
import { AiPagesService } from "@/server/billing/ai-pages/AiPagesService";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { AuditRepository } from "@/server/features/audit/repositories/AuditRepository";
import {
  AuditAiReportRepository,
  type AuditAiReportRow,
} from "@/server/features/audit/repositories/AuditAiReportRepository";
import { AuditResultsService } from "@/server/features/audit/services/AuditResultsService";
import {
  AI_REPORT_SYSTEM_PROMPT,
  buildAuditAiReportInput,
  toStoredReport,
  type AuditAiReportInput,
} from "@/server/features/audit/services/auditAiReportInput";
import { AppError, asAppError, describeError } from "@/server/lib/errors";
import {
  buildChatAgentModel,
  getOpenRouterAccess,
  type OpenRouterAccess,
} from "@/server/lib/openrouter";
import { getWorkersEnv } from "@/server/lib/runtime-env";
import { startWorkflow } from "@/server/lib/startWorkflow";
import {
  AI_REPORT_MAX_OUTPUT_TOKENS,
  AI_REPORT_MODELS,
  aiReportModelSchema,
  aiRunPages,
  auditAiReportSchema,
  type AiReportModelId,
  type AuditAiReport,
  type AuditAiReportState,
} from "@/shared/audit-ai-report";
import { AuditStatus } from "@/shared/audit-status";
import { errorCodeSchema } from "@/shared/error-codes";
import { isGuestEmail } from "@/shared/guest-account";

/**
 * A generation this old is taken to have died with its job: twice the job
 * step's timeout.
 */
const STUCK_AFTER_MS = 10 * 60_000;
const MODEL_TIMEOUT_MS = 150_000;

async function requireAudit(auditId: string, projectId: string) {
  const audit = await AuditRepository.getAuditForProject(auditId, projectId);
  if (!audit) throw new AppError("NOT_FOUND");
  return audit;
}

function parseStoredReport(reportJson: string): AuditAiReport | null {
  try {
    const parsed = auditAiReportSchema.safeParse(JSON.parse(reportJson));
    if (parsed.success) return parsed.data;
  } catch {
    // Reported below with the other unreadable reports.
  }
  console.error("audit_ai_report:unreadable_report");
  return null;
}

/**
 * The state a row shows. A generation that stalled shows the report it was
 * replacing, or fails when there was none; the next claim takes it over.
 */
function toState(
  row: AuditAiReportRow | null,
  auditCompletedAt: string | null,
): AuditAiReportState {
  if (!row) return { status: "none" };
  const stalled =
    row.status === "generating" &&
    Date.parse(row.createdAt) < Date.now() - STUCK_AFTER_MS;
  if (row.status === "generating" && !stalled) {
    return { status: "generating", startedAt: row.createdAt };
  }
  const report = row.reportJson ? parseStoredReport(row.reportJson) : null;
  if (report) {
    return {
      status: "ready",
      report,
      model: row.model ?? "",
      generatedAt: row.completedAt ?? row.createdAt,
      stale: row.auditCompletedAt !== auditCompletedAt,
    };
  }
  // A report of an older shape: there is nothing to show, so it reads as no
  // report and the next run replaces it.
  if (row.reportJson && !row.errorCode) return { status: "none" };
  return {
    status: "failed",
    errorCode: errorCodeSchema.catch("INTERNAL_ERROR").parse(row.errorCode),
  };
}

async function get(
  auditId: string,
  projectId: string,
): Promise<AuditAiReportState> {
  const audit = await requireAudit(auditId, projectId);
  return toState(await AuditAiReportRepository.get(auditId), audit.completedAt);
}

/** One model call: the report and the model that wrote it. */
async function writeReport(
  access: OpenRouterAccess,
  input: AuditAiReportInput,
  modelId: AiReportModelId,
) {
  // Reasoning shares the output cap; "medium" leaves room for the report.
  const model = buildChatAgentModel(
    access,
    AI_REPORT_MODELS[modelId].slug,
    "medium",
  );
  const result = await generateText({
    model,
    output: Output.object({ schema: aiReportModelSchema }),
    // Reasoning counts toward the cap.
    maxOutputTokens: AI_REPORT_MAX_OUTPUT_TOKENS,
    abortSignal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
    system: AI_REPORT_SYSTEM_PROMPT,
    prompt: input.prompt,
  });
  return {
    report: toStoredReport(result.output, input),
    model: result.response.modelId || model.modelId,
  };
}

type GenerateInput = {
  auditId: string;
  regenerate: boolean;
  model: AiReportModelId;
};

type Customer = BillingCustomerContext & { projectId: string };

/** A claimed generation, its reserved pages and all, for the background job. */
export type AiReportJob = {
  auditId: string;
  model: AiReportModelId;
  startedAt: string;
  /** The AI pages it holds; null when nothing is charged (self-hosted). */
  reservationId: string | null;
};

function requireOpenRouter(workersEnv: Partial<Env>) {
  const access = getOpenRouterAccess(workersEnv);
  if (!access) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "OpenRouter is not set up for this deployment (OPENROUTER_API_KEY).",
    );
  }
  return access;
}

/**
 * Ends a generation that wrote nothing and returns why. A refused
 * reservation ran nothing, so the row goes back as it was: a stored refusal
 * would outlast the pages bought later.
 */
async function endGeneration(
  generation: { auditId: string; startedAt: string },
  error: unknown,
) {
  // A model or provider failure: unreachable, timed out, or an answer that
  // isn't a report.
  const failure =
    asAppError(error) ??
    new AppError("UPSTREAM_UNAVAILABLE", describeError(error));
  if (failure.code !== "INSUFFICIENT_CREDITS") {
    console.error("audit_ai_report:failed", {
      auditId: generation.auditId,
      error: describeError(error),
    });
  }
  const end =
    failure.code === "INSUFFICIENT_CREDITS"
      ? AuditAiReportRepository.abandon(generation)
      : AuditAiReportRepository.fail({
          ...generation,
          errorCode: failure.code,
        });
  await end.catch((failError: unknown) => {
    // The row shows as stalled, then failed, after STUCK_AFTER_MS.
    console.error("audit_ai_report:fail_write_failed", {
      auditId: generation.auditId,
      error: describeError(failError),
    });
  });
  return failure;
}

/**
 * Starts the audit's report with the chosen model, or returns the one it
 * has (`regenerate` replaces a ready report and charges again). Returns
 * "generating" once the job is on its way; the report shows when saved.
 */
async function generate(
  input: GenerateInput,
  customer: Customer,
): Promise<AuditAiReportState> {
  // The report is paid: a guest signs in first, and their audit comes along.
  if (isGuestEmail(customer.userEmail)) {
    throw new AppError("SIGN_IN_REQUIRED", "Guests sign in for an AI report.");
  }
  const { auditId } = input;
  const summary = await AuditResultsService.getSummary(
    auditId,
    customer.projectId,
  );
  const { status, completedAt } = summary.audit;
  const finished =
    status === AuditStatus.Completed || status === AuditStatus.Failed;
  if (!finished || summary.pageCount === 0) {
    throw new AppError(
      "VALIDATION_ERROR",
      "An AI report needs a finished audit with crawled pages.",
    );
  }
  const row = await AuditAiReportRepository.get(auditId);
  const current = toState(row, completedAt);
  if (current.status === "generating") return current;
  if (current.status === "ready" && !input.regenerate) return current;

  requireOpenRouter((await getWorkersEnv()) ?? {});
  const startedAt = new Date().toISOString();
  const generation = { auditId, startedAt };
  const claimed = await AuditAiReportRepository.claim({
    ...generation,
    userId: customer.userId,
    staleBefore: new Date(Date.now() - STUCK_AFTER_MS).toISOString(),
    // An unreadable older report is replaced as if regenerating.
    regenerate:
      input.regenerate ||
      (row?.reportJson != null && current.status !== "ready"),
  });
  // Another click got there first: show what it is doing.
  if (!claimed) {
    return toState(await AuditAiReportRepository.get(auditId), completedAt);
  }

  let reservationId: string | null = null;
  try {
    reservationId = await AiPagesService.reserve({
      organizationId: customer.organizationId,
      kind: "summary",
      auditId,
      pages: aiRunPages({ kind: "summary", model: input.model }),
    });
    await startWorkflow(
      env.AUDIT_AI_WORKFLOW,
      {
        id: crypto.randomUUID(),
        // Only the billing fields: the request context is not serializable.
        params: {
          kind: "report",
          job: { auditId, model: input.model, startedAt, reservationId },
          customer: {
            organizationId: customer.organizationId,
            userId: customer.userId,
            userEmail: customer.userEmail,
            projectId: customer.projectId,
          },
        },
      },
      "audit AI report",
    );
  } catch (error) {
    await AiPagesService.end(reservationId, "returned");
    throw await endGeneration(generation, error);
  }
  return { status: "generating", startedAt };
}

/**
 * The paid part, a step of the background job: writes the report, saves it
 * and settles the pages reserved when it started. Never throws: a failure
 * gives the pages back and leaves the report failed, or on the one it was
 * replacing. The report is saved before the pages settle: it is paid for
 * either way, so a failed settle must not throw it away.
 */
async function write(job: AiReportJob, customer: Customer) {
  const generation = { auditId: job.auditId, startedAt: job.startedAt };
  try {
    const access = requireOpenRouter((await getWorkersEnv()) ?? {});
    const summary = await AuditResultsService.getSummary(
      job.auditId,
      customer.projectId,
    );
    const reportInput = await buildAuditAiReportInput(summary);
    const written = await writeReport(access, reportInput, job.model);
    const saved = await AuditAiReportRepository.saveReport({
      ...generation,
      reportJson: JSON.stringify(written.report),
      model: written.model,
      auditCompletedAt: summary.audit.completedAt,
      completedAt: new Date().toISOString(),
    });
    if (!saved) {
      throw new AppError("CONFLICT", "A later generation took over.");
    }
  } catch (error) {
    await AiPagesService.end(job.reservationId, "returned");
    await endGeneration(generation, error);
    return;
  }
  await AiPagesService.end(job.reservationId, "settled");
}

export const AuditAiReportService = { get, generate, write } as const;
