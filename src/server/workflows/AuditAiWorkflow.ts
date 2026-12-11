import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from "cloudflare:workers";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { AuditAiPageReviewService } from "@/server/features/audit/services/AuditAiPageReviewService";
import {
  AuditAiReportService,
  type AiReportJob,
} from "@/server/features/audit/services/AuditAiReportService";
import { describeError } from "@/server/lib/errors";
import { startWorkflow } from "@/server/lib/startWorkflow";
import {
  FREE_AI_PREVIEW_PAGES,
  PAGE_REVIEW_BATCH,
} from "@/shared/audit-ai-page-review";
import { pgStep } from "./pgStep";
import { yieldingStep } from "./yieldingStep";

type Customer = BillingCustomerContext & { projectId: string };

// The AI summary of an audit, or the review of every page: paid, or the
// free check of a few named pages (AuditAiPreviewService), which never
// touches the AI pages.
type AuditAiPayload =
  | { kind: "report"; job: AiReportJob; customer: Customer }
  | ({ kind: "pages"; auditId: string; customer: Customer } & (
      | { free?: false }
      | { free: true; urls: string[] }
    ));

// Paid model calls run once: a retry would pay for the same work again. The
// timeout covers a model call of up to 150 s (two side by side for pages)
// plus reserving and settling its AI pages.
const ONCE = {
  retries: { limit: 0, delay: "1 second" as const },
  timeout: "5 minutes" as const,
};
// Steps that only write our own rows are free and safe to repeat.
const FREE_STEP = {
  retries: { limit: 2, delay: "10 seconds" as const },
  timeout: "2 minutes" as const,
};
// Two model calls side by side per step.
const PAGES_PER_STEP = PAGE_REVIEW_BATCH * 2;

/**
 * An audit's paid AI runs, on the server so they go on after the page that
 * started them reloads or closes: the summary in one step
 * (AuditAiReportService.write), or every page, a few queued pages a run,
 * each run starting the next (AuditAiPageReviewService.reviewPages).
 */
export class AuditAiWorkflow extends WorkflowEntrypoint<Env, AuditAiPayload> {
  async run(event: WorkflowEvent<AuditAiPayload>, engineStep: WorkflowStep) {
    const step = yieldingStep(engineStep);
    const { payload } = event;
    if (payload.kind === "report") {
      const { job, customer } = payload;
      try {
        await pgStep(step, "report", ONCE, () =>
          AuditAiReportService.write(job, customer),
        );
      } catch (error) {
        // Only a step the engine cut off: the report reads as failed once
        // it stalls, and its reserved pages go back when they expire.
        console.error(
          `[audit-ai] ${job.auditId} report failed: ${describeError(error)}`,
          error,
        );
      }
      return;
    }
    const { auditId, customer } = payload;
    const free = payload.free === true;
    let urls: string[] = [];
    try {
      // A free run reviews only the pages it was given, in one step.
      urls = payload.free
        ? payload.urls.slice(0, FREE_AI_PREVIEW_PAGES)
        : await pgStep(step, "plan", FREE_STEP, () =>
            AuditAiPageReviewService.queuedUrls(auditId),
          );
      // One step of pages per run, and a fresh run for the rest. A run's
      // subrequest budget (50 on Workers Free) is shared by all its steps,
      // so one run for every page would run out partway, after paying for
      // model calls whose results it could no longer bill or save.
      const pages = urls.slice(0, PAGES_PER_STEP);
      if (pages.length === 0) return;
      // Reading and parsing the pages is free and safe to repeat; it gets
      // its own step so its CPU (10 ms a step on Workers Free) never cuts
      // off the paid step after its model call.
      const prepared = await pgStep(step, "read", FREE_STEP, () =>
        AuditAiPageReviewService.preparePages(
          { auditId, urls: pages },
          customer,
        ),
      );
      let outOfCredits = false;
      try {
        ({ outOfCredits } = await pgStep(step, "review", ONCE, () =>
          AuditAiPageReviewService.reviewPages(
            { auditId, pages: prepared, free },
            customer,
          ),
        ));
      } catch (error) {
        // A failed step fails its pages instead of paying for them again.
        console.error(
          `[audit-ai] ${auditId} pages failed: ${describeError(error)}`,
          error,
        );
        await pgStep(step, "fail-pages", FREE_STEP, () =>
          AuditAiPageReviewService.failUnfinished(
            auditId,
            pages,
            "UPSTREAM_UNAVAILABLE",
          ),
        );
      }
      const rest = free ? [] : urls.slice(PAGES_PER_STEP);
      if (outOfCredits) {
        await pgStep(step, "out-of-credits", FREE_STEP, () =>
          AuditAiPageReviewService.failUnfinished(
            auditId,
            rest,
            "INSUFFICIENT_CREDITS",
          ),
        );
        return;
      }
      if (rest.length > 0) {
        // The next run plans again from the pages still queued. Its id is a
        // step result, so a retried create finds the same run instead of
        // starting a second one.
        const nextId = await pgStep(step, "next-id", FREE_STEP, () =>
          Promise.resolve(crypto.randomUUID()),
        );
        await pgStep(step, "next", FREE_STEP, async () => {
          await startWorkflow(
            this.env.AUDIT_AI_WORKFLOW,
            { id: nextId, params: payload },
            "audit-ai-pages",
          );
          return true;
        });
      }
    } catch (error) {
      console.error(
        `[audit-ai] ${auditId} failed: ${describeError(error)}`,
        error,
      );
      await pgStep(step, "fail", FREE_STEP, () =>
        AuditAiPageReviewService.failUnfinished(
          auditId,
          urls,
          "UPSTREAM_UNAVAILABLE",
        ),
      );
    }
  }
}
