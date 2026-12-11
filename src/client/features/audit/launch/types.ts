import {
  DEFAULT_AUDIT_PAGES,
  FREE_MAX_AUDIT_PAGES,
  GUEST_MAX_AUDIT_PAGES,
  MIN_AUDIT_PAGES,
  PAID_MAX_AUDIT_PAGES,
} from "@/shared/audit-limits";

export const MIN_PAGES = MIN_AUDIT_PAGES;

/** The most pages an audit may check: the server's limits by tier. */
export function getMaxPagesLimit(isFreePlan: boolean, isGuest: boolean) {
  if (isGuest) return GUEST_MAX_AUDIT_PAGES;
  return isFreePlan ? FREE_MAX_AUDIT_PAGES : PAID_MAX_AUDIT_PAGES;
}

/**
 * The fewest pages the form offers: the audit minimum, or fewer when that's
 * all the month's free pages have left.
 */
export function minPagesFor(maxPagesLimit: number) {
  return Math.max(0, Math.min(MIN_PAGES, maxPagesLimit));
}

/** The page limit an audit runs with for what is typed in the form. */
export function clampMaxPagesInput(input: string, maxPagesLimit: number) {
  const min = minPagesFor(maxPagesLimit);
  const value = input ? Number.parseInt(input, 10) : min;
  return Number.isFinite(value)
    ? Math.max(min, Math.min(maxPagesLimit, Math.round(value)))
    : min;
}

export type LaunchFormValues = {
  url: string;
  maxPagesInput: string;
  runLighthouse: boolean;
  renderJavaScript: boolean;
  /** One path pattern per line. */
  excludePathsInput: string;
};

export const DEFAULT_LAUNCH_FORM_VALUES: LaunchFormValues = {
  url: "",
  maxPagesInput: String(DEFAULT_AUDIT_PAGES),
  runLighthouse: false,
  renderJavaScript: false,
  excludePathsInput: "",
};
