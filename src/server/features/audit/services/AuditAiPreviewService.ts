/**
 * The free AI check of a finished audit: on hosted, the AI page review of
 * FREE_AI_PREVIEW_PAGES pages (the start page, then the ones with the most
 * problems) on Quick, once per audit, guests included. It runs as the paid
 * review does (AuditAiWorkflow), with `free: true`, so it never reserves or
 * settles AI pages; reviewing the rest is the paid review, which skips the
 * pages this one checked.
 */
import { env } from "cloudflare:workers";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { AuditAiPageReviewRepository } from "@/server/features/audit/repositories/AuditAiPageReviewRepository";
import { AuditRepository } from "@/server/features/audit/repositories/AuditRepository";
import { AppError, describeError } from "@/server/lib/errors";
import { getOpenRouterAccess } from "@/server/lib/openrouter";
import {
  getWorkersEnv,
  isHostedServerAuthMode,
} from "@/server/lib/runtime-env";
import { startWorkflow } from "@/server/lib/startWorkflow";
import { FREE_AI_PREVIEW_PAGES } from "@/shared/audit-ai-page-review";
import { AI_REPORT_MODELS, PAGE_REVIEW_MODEL } from "@/shared/audit-ai-report";
import { AuditStatus } from "@/shared/audit-status";

type Customer = BillingCustomerContext & { projectId: string };

/** The start URL as given, and its site's home page. */
function startUrls(startUrl: string) {
  try {
    return [startUrl, new URL("/", startUrl).href];
  } catch {
    return [startUrl];
  }
}

/**
 * Starts the free check when the audit is complete and none of its pages has
 * a review row yet; otherwise does nothing and says so. Self-hosted, where
 * the AI runs on the operator's own key, and a deployment without OpenRouter
 * never start one.
 */
async function start(
  input: { auditId: string },
  customer: Customer,
): Promise<{ started: boolean }> {
  const { auditId } = input;
  const audit = await AuditRepository.getAuditForProject(
    auditId,
    customer.projectId,
  );
  if (!audit) throw new AppError("NOT_FOUND");
  if (audit.status !== AuditStatus.Completed) return { started: false };
  if (!(await isHostedServerAuthMode())) return { started: false };
  if (!getOpenRouterAccess((await getWorkersEnv()) ?? {})) {
    return { started: false };
  }
  const urls = await AuditAiPageReviewRepository.queuePreview(auditId, {
    startUrls: startUrls(audit.startUrl),
    limit: FREE_AI_PREVIEW_PAGES,
    model: AI_REPORT_MODELS[PAGE_REVIEW_MODEL].slug,
  });
  if (urls.length === 0) return { started: false };
  try {
    await startWorkflow(
      env.AUDIT_AI_WORKFLOW,
      {
        id: crypto.randomUUID(),
        // Only the fields the run reads: the request context is not
        // serializable.
        params: {
          kind: "pages",
          auditId,
          free: true,
          urls,
          customer: {
            organizationId: customer.organizationId,
            userId: customer.userId,
            userEmail: customer.userEmail,
            projectId: customer.projectId,
          },
        },
      },
      "audit AI free check",
    );
  } catch (error) {
    // Failed pages count as not checked: the paid review takes them.
    console.error("audit_ai_preview:start_failed", {
      auditId,
      error: describeError(error),
    });
    await AuditAiPageReviewRepository.failUnfinished(
      auditId,
      urls,
      "UPSTREAM_UNAVAILABLE",
    );
    return { started: false };
  }
  return { started: true };
}

export const AuditAiPreviewService = { start } as const;
