import { useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { refreshAuditQueries } from "@/client/features/audit/auditQueryCache";
import { Link } from "@tanstack/react-router";
import {
  ArrowRightIcon,
  CaretDownIcon,
  CaretUpIcon,
  PauseCircleIcon,
} from "@phosphor-icons/react";
import { fmtInt, Spinner } from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { continueAudit } from "@/serverFunctions/audit";
import { SUBSCRIBE_ROUTE } from "@/shared/billing";
import { LAUNCHED } from "@/shared/launch";
import { GUEST_MAX_AUDIT_PAGES, MIN_AUDIT_PAGES } from "@/shared/audit-limits";
import { UncheckedPages } from "@/client/features/audit/results/UncheckedPages";
import { useRerunAudit } from "@/client/features/audit/results/useRerunAudit";
import type { AuditResultsData } from "@/client/features/audit/results/types";
import {
  crawlQuotaText,
  useCrawlQuota,
  type CrawlQuota,
} from "@/client/features/audit/shared";
import { getMaxPagesLimit } from "@/client/features/audit/launch/types";
import { TermsAgreementNotice } from "@/client/features/auth/AuthPage";
import {
  GuestGoogleButton,
  useGuestGoogleSignIn,
  useIsGuestSession,
} from "@/client/features/auth/GuestSignIn";
import type { useHostedPlanGate } from "@/client/features/billing/HostedPlanGate";

/**
 * The most pages a continued audit may reach: the plan's per-audit limit,
 * and the pages it has plus the month's free pages left (a continued crawl
 * checks only pages past those it has).
 */
export function useContinueLimit(
  projectId: string,
  plan: ReturnType<typeof useHostedPlanGate>,
  pagesChecked: number,
) {
  const planMax = getMaxPagesLimit(plan !== "paid", useIsGuestSession());
  const crawlQuota = useCrawlQuota(projectId).data ?? null;
  return {
    crawlQuota,
    planMax: crawlQuota
      ? Math.min(planMax, pagesChecked + crawlQuota.remaining)
      : planMax,
  };
}

/**
 * A guest's audit at the guest page limit: signing in raises the limit and
 * brings this audit along (GuestSignIn.tsx), so the way on is to sign in.
 */
function GuestContinueSignIn() {
  const google = useGuestGoogleSignIn();
  return (
    <>
      <p className="o-continue-plan">
        Guest audits check up to {fmtInt(GUEST_MAX_AUDIT_PAGES)} pages. Sign in
        to continue this one. Your free pages this month still apply.
      </p>
      <div className="o-continue-form">
        <GuestGoogleButton google={google}>
          Continue with Google
        </GuestGoogleButton>
        <TermsAgreementNotice
          action="By continuing with Google"
          className="o-continue-hint"
        />
      </div>
      {google.error ? (
        <p className="o-bad-text" role="alert">
          {google.error}
        </p>
      ) : null}
    </>
  );
}

/**
 * Shown when an audit stopped with pages left (at its page limit, or part
 * way through a failed run): how far it got, the pages it didn't check, and
 * a way to check them without crawling the checked pages again. Once the
 * crawl is no longer kept, the same form starts a new audit with a higher
 * limit instead.
 */
export function ContinueCrawl({
  projectId,
  audit,
  pagesChecked,
  notChecked,
  stoppedEarly,
  continuable,
  plan,
  planMax,
  crawlQuota,
  uncheckedUrls,
  canonicalHost,
}: {
  projectId: string;
  audit: AuditResultsData["audit"];
  pagesChecked: number;
  notChecked: number;
  /** The run failed part way, rather than reaching its page limit. */
  stoppedEarly: boolean;
  /** False once the crawl is no longer kept (7 days) or still loading. */
  continuable: boolean | undefined;
  plan: "loading" | "free" | "paid";
  /**
   * The most pages an audit on this plan may check, cut to the pages it has
   * plus the month's free pages left.
   */
  planMax: number;
  /** The organization's free pages this month, on a plan that has a quota. */
  crawlQuota: CrawlQuota | null;
  /** The first pages not checked, while the crawl is kept. */
  uncheckedUrls: string[];
  canonicalHost: string;
}) {
  const found = pagesChecked + notChecked;
  const isGuest = useIsGuestSession();
  // Until it's edited the field follows the plan's limit, which is only
  // known once the plan has loaded.
  const [input, setInput] = useState<string | null>(null);
  const value = input ?? String(Math.min(found, planMax));
  const target = Math.min(Number.parseInt(value, 10) || 0, planMax);
  const inputId = useId();
  const listId = useId();
  const [showPages, setShowPages] = useState(false);
  const queryClient = useQueryClient();
  const run = useMutation({
    mutationFn: () =>
      continueAudit({
        // At least the minimum; the server cuts it to the month's free
        // pages left.
        data: {
          projectId,
          auditId: audit.id,
          maxPages: Math.max(MIN_AUDIT_PAGES, target),
        },
      }),
    // The status flips to running; the report is rebuilt when the run ends.
    onSuccess: () => refreshAuditQueries(queryClient, projectId, audit.id),
  });
  const rerun = useRerunAudit({
    projectId,
    audit,
    renderJavaScript: audit.config.renderJavaScript === true,
    maxPages: target,
  });
  const expired = continuable === false;
  const action = expired ? rerun : run;
  const atPlanMax = pagesChecked >= planMax;
  const outOfPages = crawlQuota?.remaining === 0;
  const tooFew = target <= pagesChecked;
  const them = notChecked === 1 ? "it" : "them";

  return (
    <section
      className="o-panel o-thick o-cast o-continue"
      aria-label="Continue the audit"
    >
      <div className="o-continue-top">
        <PauseCircleIcon className="o-continue-ic" weight="fill" aria-hidden />
        <div className="o-continue-body">
          <h2>
            {stoppedEarly
              ? "Continue where it stopped"
              : `Stopped at the ${fmtInt(audit.config.maxPages)}-page limit`}
          </h2>
          <p>
            {fmtInt(notChecked)} more{" "}
            {notChecked === 1 ? "page was" : "pages were"} found but not
            checked.{" "}
            {expired
              ? `The saved crawl has expired, so run a new audit with a higher limit to include ${them}.`
              : atPlanMax
                ? null
                : `Continue checks only ${notChecked === 1 ? "that one" : "those"}, not the pages already checked.`}
          </p>
          {plan === "loading" ? null : crawlQuota && outOfPages ? (
            <p className="o-continue-plan">{crawlQuotaText(crawlQuota)}</p>
          ) : atPlanMax ? (
            isGuest ? (
              <GuestContinueSignIn />
            ) : plan === "free" && LAUNCHED.plans ? (
              <p className="o-continue-plan">
                Free audits check up to {fmtInt(planMax)} pages.{" "}
                <Link to={SUBSCRIBE_ROUTE} search={{ upgrade: true }}>
                  Upgrade
                </Link>{" "}
                to check the other {fmtInt(notChecked)}.
              </p>
            ) : (
              <p className="o-continue-plan">
                An audit checks up to {fmtInt(planMax)} pages, so this one
                can&apos;t check the other {fmtInt(notChecked)}.
              </p>
            )
          ) : (
            <form
              className="o-continue-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (!tooFew) action.mutate();
              }}
            >
              <label className="o-field" htmlFor={inputId}>
                <span className="o-field-pre">Check up to</span>
                <input
                  id={inputId}
                  type="text"
                  inputMode="numeric"
                  value={value}
                  aria-describedby={`${inputId}-hint`}
                  onChange={(event) => {
                    if (/^\d*$/.test(event.target.value))
                      setInput(event.target.value);
                  }}
                />
                <span className="o-unit">pages</span>
              </label>
              <button
                type="submit"
                className="o-btn o-btn-primary"
                disabled={
                  action.isPending || continuable === undefined || tooFew
                }
              >
                {action.isPending ? <Spinner size="xs" /> : null}
                {expired ? "Run new audit" : "Continue"}
                <ArrowRightIcon aria-hidden />
              </button>
              <span id={`${inputId}-hint`} className="o-continue-hint">
                {tooFew ? `Enter more than ${fmtInt(pagesChecked)}. ` : null}
                {plan === "free" && LAUNCHED.plans && found > planMax ? (
                  <>
                    Free audits check up to {fmtInt(planMax)} pages.{" "}
                    <Link to={SUBSCRIBE_ROUTE} search={{ upgrade: true }}>
                      Upgrade
                    </Link>{" "}
                    to check all {fmtInt(found)}.
                  </>
                ) : null}
                {crawlQuota ? crawlQuotaText(crawlQuota) : null}
              </span>
            </form>
          )}
          {action.isError ? (
            <p className="o-bad-text" role="alert">
              {getStandardErrorMessage(
                action.error,
                expired
                  ? "Couldn't start the audit."
                  : "Couldn't continue the audit.",
              )}
            </p>
          ) : null}
          {uncheckedUrls.length > 0 ? (
            <button
              type="button"
              className="o-btn o-btn-quiet o-sm o-continue-toggle"
              aria-expanded={showPages}
              aria-controls={listId}
              onClick={() => setShowPages((shown) => !shown)}
            >
              {showPages ? (
                <CaretUpIcon aria-hidden />
              ) : (
                <CaretDownIcon aria-hidden />
              )}
              {showPages ? "Hide pages not checked" : "Show pages not checked"}
            </button>
          ) : null}
        </div>
      </div>
      {showPages ? (
        <UncheckedPages
          id={listId}
          urls={uncheckedUrls}
          total={notChecked}
          canonicalHost={canonicalHost}
        />
      ) : null}
    </section>
  );
}
