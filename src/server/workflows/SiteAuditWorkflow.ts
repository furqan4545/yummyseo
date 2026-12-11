/**
 * Cloudflare Workflow for site audit crawling.
 *
 * Each step is durable - if a step fails, it retries without redoing
 * completed steps.
 */
import { AuditStatus } from "@/shared/audit-status";
import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from "cloudflare:workers";
import { NonRetryableError } from "cloudflare:workflows";
import { withPgClient } from "@/db";
import { getAuditScratchpad } from "@/server/features/audit/AuditScratchpad";
import { yieldingStep } from "@/server/workflows/yieldingStep";
import { startWorkflow } from "@/server/lib/startWorkflow";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { AuditRepository } from "@/server/features/audit/repositories/AuditRepository";
import {
  CrawlerCredentialService,
  type SealedCrawlerAccess,
} from "@/server/features/audit/services/CrawlerCredentialService";
import { classifyAuditError } from "@/server/lib/audit/audit-errors";
import {
  settleRenderingLocks,
  type RenderingLock,
} from "@/server/lib/audit/rendering-billing";
import type { AuditConfig } from "@/server/lib/audit/types";
import { captureServerError, captureServerEvent } from "@/server/lib/posthog";
import { runAuditPhases } from "@/server/workflows/siteAuditWorkflowPhases";
import { resolveAuditStart } from "@/server/workflows/siteAuditStart";
import { pgStep } from "@/server/workflows/pgStep";
import {
  DB_STEP,
  SETTLE_RENDERING_STEP,
  START_URL_STEP,
} from "@/server/workflows/auditStepConfigs";
import type { RenderUsage } from "@/shared/audit-rendering";
import { describeError } from "@/server/lib/errors";
import { RENDERED_CRAWL_TIME_LIMIT_HOURS } from "@/shared/audit-limits";
import { CRAWL_STOP_ISSUE_TYPES } from "@/shared/audit-issues";

interface AuditParams {
  auditId: string;
  billingCustomer: BillingCustomerContext;
  projectId: string;
  startUrl: string;
  config: AuditConfig;
  /**
   * Crawler-access credential (Shopify signature) for the audited host.
   * Carried in workflow params, never in `config`: config is persisted on the
   * audit row and returned to the client. Params are persisted by the workflow
   * engine too, so the values stay encrypted here and are decrypted in memory
   * below, outside any step whose result would be checkpointed.
   */
  access?: SealedCrawlerAccess | null;
  /** Credits held for a hosted rendered audit, settled when the audit ends. */
  renderLocks?: RenderingLock[];
  /**
   * This run continues a completed audit that stopped at its page limit. Its
   * start URL and config are the ones the first run resolved, so the start
   * probe is skipped.
   */
  continued?: boolean;
  /**
   * A continued run of an audit whose earlier run failed before its
   * Lighthouse checks: they run after the crawl, as on a first run.
   */
  lighthouseOnContinue?: boolean;
  /**
   * A continued run that checks the audit's failed pages again: they go back
   * in the queue, and links on them aren't followed.
   */
  retryFailed?: boolean;
  /**
   * Set on a run that an earlier run of the same audit started because it
   * ran out of subrequests (Workers Free allows a run 50 fetches). The audit
   * stays running across runs and the last one finalizes it.
   */
  handOff?: {
    /** What the earlier runs rendered, settled with this run's at the end. */
    renderUsage: RenderUsage;
    /** The first run's rendering deadline. */
    renderDeadlineAt?: number;
  };
}

export class SiteAuditWorkflow extends WorkflowEntrypoint<Env, AuditParams> {
  async run(event: WorkflowEvent<AuditParams>, step: WorkflowStep) {
    // Scope a per-request Postgres client for this workflow invocation (no-op in
    // D1 mode). The socket is reclaimed when the invocation ends, so there is
    // nothing to tear down here.
    return withPgClient(() => this.runScoped(event, yieldingStep(step)));
  }

  private async runScoped(
    event: WorkflowEvent<AuditParams>,
    step: WorkflowStep,
  ) {
    const { auditId, billingCustomer, projectId, handOff } = event.payload;
    // Summed from checkpointed chunk results, so a replay rebuilds it exactly.
    // A run handed the crawl starts from what the runs before it rendered.
    const renderUsage: RenderUsage = {
      cloudflareAttempts: handOff?.renderUsage.cloudflareAttempts ?? 0,
      contextCredits: handOff?.renderUsage.contextCredits ?? 0,
    };
    // Set once a new run has taken the audit over: that run settles it.
    let handedOn = false;

    try {
      // Inside a step so the D1 read is retried and replay-cached; a bare
      // read here would re-execute on every replay and a transient failure
      // would kill the instance before the catch below exists.
      await pgStep(step, "validate-context", DB_STEP, async () => {
        const audit = await AuditRepository.getAuditForWorkflow(
          auditId,
          event.instanceId,
        );

        if (!audit) {
          throw new Error("Audit workflow context mismatch");
        }

        if (audit.projectId !== projectId) {
          throw new Error("Audit workflow project mismatch");
        }
      });

      // Probing the site happens here, not when the audit starts, so a
      // slow site never delays the response that starts the audit.
      const { startUrl, config, access } = event.payload.continued
        ? event.payload
        : await pgStep(step, "resolve-start-url", START_URL_STEP, () =>
            resolveAuditStart({
              auditId,
              organizationId: billingCustomer.organizationId,
              projectId,
              startUrl: event.payload.startUrl,
              config: event.payload.config,
              access: event.payload.access,
            }),
          );
      const resumeFrom = event.payload.continued
        ? await pgStep(step, "resume-frontier", DB_STEP, async () => {
            const scratchpad = getAuditScratchpad(auditId);
            // Only the run the user started: a run handed the retry over
            // must not queue pages that just failed again.
            if (event.payload.retryFailed && !handOff) {
              await scratchpad.requeue(
                await AuditRepository.getFailedPageUrls(auditId),
              );
              await AuditRepository.deleteFailedPageIssues(auditId);
            }
            const { attempted, pending, seen, lastChunkNo } =
              await scratchpad.resume(handOff !== undefined);
            // The kept frontier was cleaned up after the service checked it.
            if (seen === 0) {
              throw new NonRetryableError(
                "This audit's crawl is no longer kept, so it can't continue.",
              );
            }
            // The earlier run's note on why it stopped no longer describes
            // the audit; finalize writes this run's.
            await AuditRepository.deleteIssuesOfTypes(
              auditId,
              CRAWL_STOP_ISSUE_TYPES,
            );
            return { attempted, pending, seen, lastChunkNo };
          })
        : undefined;

      const renderHold = renderHoldFor(event);
      const skipLighthouse =
        event.payload.continued === true &&
        event.payload.lighthouseOnContinue !== true;
      const outcome = await runAuditPhases(step, {
        auditId,
        workflowInstanceId: event.instanceId,
        billingCustomer,
        projectId,
        startUrl,
        config,
        access: await CrawlerCredentialService.openCrawlerAccess(access),
        renderUsage,
        renderHold,
        resumeFrom,
        skipLighthouse,
        handedOff: handOff !== undefined,
        retryFailed: event.payload.retryFailed,
      });
      if (outcome === "continue") {
        // The id is a step result, so a retried start finds the same run
        // instead of starting a second one.
        const nextId = await pgStep(step, "next-run-id", DB_STEP, () =>
          Promise.resolve(crypto.randomUUID()),
        );
        await pgStep(step, "continue-in-new-run", DB_STEP, async () => {
          await startWorkflow(
            this.env.SITE_AUDIT_WORKFLOW,
            {
              id: nextId,
              params: {
                ...event.payload,
                startUrl,
                config,
                access,
                continued: true,
                // It runs whatever this run would have run after its crawl.
                lighthouseOnContinue: !skipLighthouse,
                handOff: {
                  renderUsage: { ...renderUsage },
                  renderDeadlineAt: renderHold?.deadlineAt,
                },
              },
            },
            "site audit",
          );
          // After the start: the new run's first step waits for this (it
          // retries until the audit names it), and a status read in between
          // still finds this run alive.
          await AuditRepository.handOffAudit(auditId, event.instanceId, nextId);
        });
        handedOn = true;
      }
    } catch (error) {
      console.error(`Audit ${auditId} failed: ${describeError(error)}`, error);
      // Deploy-time resets are expected churn, not actionable errors.
      const isDeployReset =
        error instanceof Error &&
        error.message.includes(
          "Durable Object reset because its code was updated",
        );
      const errorInfo = classifyAuditError(error);
      await pgStep(step, "mark-failed", DB_STEP, async () => {
        // Read the phase before failAudit stamps currentPhase = "failed".
        const runningAudit = await AuditRepository.getAuditForWorkflow(
          auditId,
          event.instanceId,
        );
        // A completed audit (e.g. cleanup failed after finalize) stays
        // completed, so it gets no failure telemetry either.
        if (runningAudit?.status !== AuditStatus.Running) return;
        await AuditRepository.failAudit(auditId, event.instanceId, {
          ...errorInfo,
          failedPhase: runningAudit?.currentPhase ?? null,
        });

        // Workflow entrypoints run outside the server-function middleware, so
        // nothing else forwards this throw to PostHog as a $exception. Captured
        // inside this step: when Cloudflare loses the invocation (internal
        // workflow errors, evicted Durable Objects), the step never runs and the
        // engine replays the audit, which usually completes.
        if (!isDeployReset) {
          await captureServerError(
            error,
            {
              source: "site_audit_workflow",
              audit_id: auditId,
              organization_id: billingCustomer.organizationId,
              project_id: projectId,
            },
            billingCustomer.userId,
          );
        }

        await captureServerEvent({
          distinctId: billingCustomer.userId,
          event: "site_audit:complete",
          organizationId: billingCustomer.organizationId,
          properties: {
            project_id: projectId,
            status: AuditStatus.Failed,
            error_code: errorInfo.errorCode,
            failed_phase: runningAudit?.currentPhase,
            pages_crawled: runningAudit?.pagesCrawled,
            pages_total: runningAudit?.pagesTotal,
            run_lighthouse: event.payload.config.lighthouseStrategy !== "none",
          },
        });
      });
      throw error;
    } finally {
      // Once, whether the audit completed or failed, after the failure is
      // recorded; by the last run when the audit went on in a new one.
      // Outside the try so a settlement error cannot fail a completed audit.
      const locks = event.payload.renderLocks ?? [];
      if (locks.length > 0 && !handedOn) {
        await pgStep(step, "settle-render-credits", SETTLE_RENDERING_STEP, () =>
          settleRenderingLocks({
            customer: billingCustomer,
            auditId,
            locks,
            usage: renderUsage,
          }),
        );
      }
    }
  }
}

function renderHoldFor(event: WorkflowEvent<AuditParams>) {
  const locks = event.payload.renderLocks ?? [];
  if (locks.length === 0) return undefined;
  return {
    // The locks are taken just before the workflow is created, so its
    // timestamp dates them, and it is the same on every replay.
    deadlineAt:
      event.payload.handOff?.renderDeadlineAt ??
      event.timestamp.getTime() + RENDERED_CRAWL_TIME_LIMIT_HOURS * 3_600_000,
    credits: locks.reduce((sum, lock) => sum + lock.estimatedCredits, 0),
  };
}
