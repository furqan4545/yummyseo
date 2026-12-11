import { env } from "cloudflare:workers";
import { getContextFetch } from "@/server/lib/provider-access";
import {
  estimateRenderingCredits,
  renderUsageCredits,
  type RenderUsage,
} from "@/shared/audit-rendering";

/**
 * One crawl chunk's rendering: the renderer when the audit renders
 * JavaScript, and this attempt's rendering counts, returned in the step
 * result (the audit's credit lock is settled once, when the audit ends).
 */
export function chunkRendering(input: {
  auditId: string;
  renderJavaScript?: boolean;
  /** What the audit rendered before this chunk. */
  renderUsage: RenderUsage;
  renderHold?: { deadlineAt: number; credits: number };
}) {
  const usage: RenderUsage = { cloudflareAttempts: 0, contextCredits: 0 };
  // Whether `pending` in-flight pages and one more, each at the Context worst
  // case, still fit the hold on top of what this audit has rendered so far.
  const canAfford = (pending: number) =>
    !input.renderHold ||
    renderUsageCredits({
      cloudflareAttempts:
        input.renderUsage.cloudflareAttempts + usage.cloudflareAttempts,
      contextCredits: input.renderUsage.contextCredits + usage.contextCredits,
    }) +
      estimateRenderingCredits(pending + 1).high <=
      input.renderHold.credits;
  const render = input.renderJavaScript
    ? async (url: string) => {
        const { RenderedPageService } =
          await import("@/server/lib/audit/rendered-page");
        return RenderedPageService.renderPage(url, {
          browser: env.BROWSER,
          // Behind an Every App gateway its calls are the audit's
          // organization's, named around the Workflow's run() and carried
          // into this step by pgStep.
          contextFetch: await getContextFetch(),
          auditId: input.auditId,
          usage,
        });
      }
    : undefined;
  return { usage, canAfford, render };
}
