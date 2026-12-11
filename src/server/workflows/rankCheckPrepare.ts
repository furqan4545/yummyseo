import { NonRetryableError } from "cloudflare:workflows";
import {
  getUsageCreditsRemaining,
  type BillingCustomerContext,
} from "@/server/billing/subscription";
import { RankTrackingRepository } from "@/server/features/rank-tracking/repositories/RankTrackingRepository";
import { sendCreditsExhaustedEvent } from "@/server/email/onboarding-drip";
import type { DataforseoAccountRef } from "@/server/lib/dataforseo/account";
import { isHostedServerAuthMode } from "@/server/lib/runtime-env";
import { READ_WINDOW_MS } from "@/server/workflows/rankCheckRetries";
import type { RankCheckParams } from "@/server/workflows/RankCheckWorkflow";
import {
  estimateRankCheckCredits,
  rankCheckCostApprovalError,
} from "@/shared/rank-tracking";

/**
 * A rank check's first step: marks the run started, picks its keywords, and
 * refuses it before any paid read when it would cost more than approved or
 * than the credits left.
 */
export async function prepareRankCheckKeywords(input: {
  runId: string;
  configId: string;
  billingCustomer: BillingCustomerContext;
  dataforseoAccount: DataforseoAccountRef;
  devices: RankCheckParams["devices"];
  serpDepth: number;
  trigger: RankCheckParams["trigger"];
  keywordIds?: string[];
  maxCostCredits?: number;
}) {
  // If stale-cleanup marked our run failed before we got here, bail out
  // rather than resurrecting a superseded run.
  const started = await RankTrackingRepository.updateRun(input.runId, {
    status: "running",
  });
  if (!started) {
    throw new NonRetryableError(`Run ${input.runId} is no longer active`);
  }

  let trackingKeywords = await RankTrackingRepository.getKeywordsForConfig(
    input.configId,
  );

  if (input.keywordIds && input.keywordIds.length > 0) {
    const idSet = new Set(input.keywordIds);
    trackingKeywords = trackingKeywords.filter((kw) => idSet.has(kw.id));
  }

  // Refusals are not retried: a retry would only repeat them, and send the
  // credits email again.
  if (trackingKeywords.length === 0) {
    throw new NonRetryableError("No keywords to track");
  }

  const { costCredits } = estimateRankCheckCredits(
    trackingKeywords.map((kw) => kw.keyword),
    input.devices,
    input.serpDepth,
  );
  if (input.maxCostCredits != null && costCredits > input.maxCostCredits) {
    throw new NonRetryableError(
      rankCheckCostApprovalError(costCredits, input.maxCostCredits),
    );
  }

  // Verify the user has enough credits for the full check before starting.
  // The estimate is the worst case, so it covers every read.
  // A timed-out Autumn read throws here instead of reading as 0 credits, so
  // the step retries it rather than refusing a customer who has credits.
  // A workspace's own DataForSEO key pays for the check itself.
  if (
    input.dataforseoAccount.kind === "platform" &&
    (await isHostedServerAuthMode())
  ) {
    const credits = await getUsageCreditsRemaining(
      input.billingCustomer.organizationId,
    );
    const available = credits.monthlyRemaining + credits.topupRemaining;
    if (available < costCredits) {
      // A spent auto-reload budget is not running out: the credits are there,
      // only held back.
      if (!credits.topupBudgetReached) {
        await sendCreditsExhaustedEvent(input.billingCustomer);
      }
      // The code alone, so the run's saved error shows the credits card.
      throw new NonRetryableError("INSUFFICIENT_CREDITS");
    }
  }

  await RankTrackingRepository.updateRun(input.runId, {
    keywordsTotal: trackingKeywords.length,
  });

  return {
    keywords: trackingKeywords.map((kw) => ({
      id: kw.id,
      keyword: kw.keyword,
    })),
    readsEndAt: Date.now() + READ_WINDOW_MS,
  };
}
