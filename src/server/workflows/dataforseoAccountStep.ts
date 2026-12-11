import type { WorkflowStep, WorkflowStepConfig } from "cloudflare:workers";
import { NonRetryableError } from "cloudflare:workflows";
import {
  pinDataforseoAccount,
  withDataforseoAccount,
  type DataforseoAccountRef,
} from "@/server/lib/dataforseo/account";
import { asAppError } from "@/server/lib/errors";
import { isDataforseoAccountErrorCode } from "@/shared/dataforseo-access";

/**
 * The DataForSEO account a run posts with, chosen once in a step so a replay
 * keeps it. Locked SEO data fails the run with the bare code (a retry would
 * only repeat it), which its saved error shows.
 */
export async function pinRunDataforseoAccount(
  organizationId: string,
): Promise<DataforseoAccountRef> {
  try {
    return await pinDataforseoAccount(organizationId);
  } catch (error) {
    const code = asAppError(error)?.code;
    if (isDataforseoAccountErrorCode(code)) throw new NonRetryableError(code);
    throw error;
  }
}

/**
 * `step` with every callback run on the account the run pinned. A step runs
 * in its own invocation, so a scope opened around run() never reaches it, and
 * tasks must be read with the account that posted them: reading them on a key
 * the workspace saved meanwhile would fail, and a run posted on plan credits
 * would never settle its charge.
 */
export function onDataforseoAccount(
  step: WorkflowStep,
  organizationId: string,
  account: DataforseoAccountRef,
): WorkflowStep {
  async function stepDo<T extends Rpc.Serializable<T>>(
    name: string,
    configOrCallback: WorkflowStepConfig | (() => Promise<T>),
    callback?: () => Promise<T>,
  ): Promise<T> {
    const pinned = (fn: () => Promise<T>) => () =>
      withDataforseoAccount(organizationId, account, fn);
    if (typeof configOrCallback === "function")
      return step.do(name, pinned(configOrCallback));
    if (!callback) throw new Error(`step ${name} has no callback`);
    return step.do(name, configOrCallback, pinned(callback));
  }
  return {
    do: stepDo,
    sleep: (name, duration) => step.sleep(name, duration),
    sleepUntil: (name, timestamp) => step.sleepUntil(name, timestamp),
    waitForEvent: (name, options) => step.waitForEvent(name, options),
  };
}
