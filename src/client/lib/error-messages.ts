import {
  crawlQuotaResetsAt,
  FREE_MAX_AUDIT_PAGES,
  FREE_MONTHLY_CRAWL_PAGES,
  formatCrawlQuotaReset,
} from "@/shared/audit-limits";
import { GATEWAY_RENDERING_NOT_SET_UP_MESSAGE } from "@/shared/audit-rendering";
import { DATAFORSEO_NOT_CONFIGURED_MESSAGE } from "@/shared/dataforseo-access";
import { isErrorCode, type ErrorCode } from "@/shared/error-codes";
import { LAUNCHED } from "@/shared/launch";
import {
  isEveryAppClientAuthMode,
  isHostedClientAuthMode,
} from "@/lib/auth-mode";

/**
 * Copy for an error we did not expect. Hosted users cannot read our logs, so
 * they get support; a self-hoster runs the server and can.
 */
export const UNEXPECTED_ERROR_MESSAGE = isHostedClientAuthMode()
  ? "Something went wrong on our end. Please try again, and contact support if it keeps happening."
  : "Something went wrong. Please try again, or check the server logs for details.";

const STANDARD_MESSAGES: Record<ErrorCode, string> = {
  UNAUTHENTICATED: "Please sign in and try again.",
  SIGN_IN_REQUIRED: "Sign in to use this. Your audits come with you.",
  AUTH_CONFIG_MISSING: isEveryAppClientAuthMode()
    ? "YummySEO can't reach your Every App gateway for this right now. An owner or admin can check its setup with pnpm everyapp status."
    : "YummySEO auth is not configured. Follow the README setup steps for Cloudflare Access.",
  PAYMENT_REQUIRED:
    "An active hosted subscription is required before you can use YummySEO.",
  INSUFFICIENT_CREDITS: LAUNCHED.plans
    ? "You don't have enough credits for this. Upgrade your plan or buy more credits to keep going."
    : "You don't have enough AI pages for this. Buy AI analysis to keep going.",
  PAYMENT_METHOD_REQUIRED:
    "We couldn't charge a card on file. Add or update your card in the billing portal, then try again.",
  PAYMENT_ACTION_REQUIRED:
    "Your bank needs more time or a confirmation for this charge. Check your balance in a minute; if nothing arrived, buy your first top-up with the Buy credits button, then turn on auto-reload.",
  AUDIT_RENDERING_UNAVAILABLE: isEveryAppClientAuthMode()
    ? GATEWAY_RENDERING_NOT_SET_UP_MESSAGE
    : "JavaScript rendering is not configured on this deployment. Ask your administrator to enable a renderer.",
  FORBIDDEN: "You do not have access to this resource.",
  NOT_FOUND: "The requested resource was not found.",
  AUDIT_CAPACITY_REACHED:
    "You've reached audit capacity for your account. Delete old audits from your projects to start a new one.",
  AUDIT_PAGE_LIMIT_EXCEEDED: LAUNCHED.plans
    ? `Free plan audits are limited to ${FREE_MAX_AUDIT_PAGES} pages. Upgrade to run larger audits.`
    : `An audit checks up to ${FREE_MAX_AUDIT_PAGES} pages. Lower the page limit and run it again.`,
  AUDIT_ALREADY_RUNNING:
    "You've reached the limit of audits running at once. Wait for one to finish or delete it before starting another.",
  // A getter, so the reset date is this month's when the error is shown.
  get CRAWL_QUOTA_EXCEEDED() {
    return `You've used all ${FREE_MONTHLY_CRAWL_PAGES} free pages for this month. They reset ${formatCrawlQuotaReset(crawlQuotaResetsAt(new Date()))}.`;
  },
  VALIDATION_ERROR: "Please check your input and try again.",
  UNKNOWN_LOCATION:
    "We couldn't find that city, county, or region. Pick a location from the list, or clear the field to search the whole country.",
  CRAWL_TARGET_BLOCKED: "This crawl target is blocked by security policy.",
  BACKLINKS_BILLING_ISSUE:
    "The connected DataForSEO account has a billing or balance issue.",
  AI_SEARCH_BILLING_ISSUE:
    "The connected DataForSEO account has a billing or balance issue.",
  AI_VISIBILITY_ERROR:
    "The AI visibility request could not be completed. Review the tracking settings and try again.",
  DATAFORSEO_AUTH_FAILED: isEveryAppClientAuthMode()
    ? "DataForSEO isn't set up on your Every App gateway yet, or rejected the key it holds. An owner or admin sets it with pnpm everyapp secret set DATAFORSEO_API_KEY, or TREG_API_TOKEN to use treg instead."
    : "DataForSEO rejected the credentials. Check that DATAFORSEO_API_KEY is the base64 of your DataForSEO login:password, and that the DataForSEO account is verified and has API access. If you use TREG_API_TOKEN instead, check the token and its balance at treg.to.",
  DATAFORSEO_NOT_CONFIGURED: DATAFORSEO_NOT_CONFIGURED_MESSAGE,
  DATAFORSEO_KEY_INVALID:
    "DataForSEO didn't accept this workspace's key, or it changed while this was running. The workspace owner can check or replace it in Settings, SEO data, then try again.",
  DATAFORSEO_BALANCE_EMPTY:
    "This workspace's DataForSEO account is out of balance. Add funds on DataForSEO, then try again.",
  RATE_LIMITED: "Too many requests. Please wait and try again.",
  UPSTREAM_UNAVAILABLE:
    "The data provider is temporarily unavailable. Please retry in a moment.",
  SUBREQUEST_LIMIT:
    "Cloudflare stopped this at its limit on requests per run. On Workers Paid, redeploy YummySEO to raise it.",
  CONFLICT: "This request conflicts with existing data.",
  INTERNAL_ERROR: UNEXPECTED_ERROR_MESSAGE,
};

export function getStandardErrorMessage(
  error: unknown,
  fallback: string = STANDARD_MESSAGES.INTERNAL_ERROR,
): string {
  if (!(error instanceof Error)) return fallback;
  if (isErrorCode(error.message)) return STANDARD_MESSAGES[error.message];
  if (error.message) return error.message;
  return fallback;
}

export function getErrorCode(error: unknown): ErrorCode | null {
  if (!(error instanceof Error)) return null;
  return isErrorCode(error.message) ? error.message : null;
}
