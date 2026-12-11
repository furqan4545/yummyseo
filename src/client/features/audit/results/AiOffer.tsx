import { useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckCircleIcon, SparkleIcon } from "@phosphor-icons/react";
import { Btn, ConfirmAction, Spinner } from "@/client/components/optic";
import { formatStartedAt } from "@/client/features/audit/shared";
import { failureText } from "@/client/features/audit/results/AiVisualReport";
import { AuditPromptButton } from "@/client/features/audit/results/AuditPromptButton";
import type { AuditResultsData } from "@/client/features/audit/results/types";
import {
  AiModelPicker,
  AiScopePicker,
  type AiScope,
} from "@/client/features/audit/results/AiPickers";
import { useAiReport } from "@/client/features/audit/results/useAiReport";
import {
  useFreeAiCheck,
  usePageReviews,
} from "@/client/features/audit/results/usePageReviews";
import {
  SiteRunLine,
  SiteRunStatus,
} from "@/client/features/audit/results/SiteRunLine";
import {
  GuestGoogleButton,
  useGuestGoogleSignIn,
  useIsGuestSession,
} from "@/client/features/auth/GuestSignIn";
import {
  AiPagesStatus,
  describeAiRun,
} from "@/client/features/audit/results/AiRunCost";
import { aiPagesQueryOptions } from "@/client/features/billing/aiPagesQuery";
import { PagePrices } from "@/client/features/billing/PagePrices";
import { useCanManageBilling } from "@/client/features/team/organizationQueries";
import { guideLink } from "@/client/features/help/guides/guideLinks";
import { useSamAccess } from "@/client/features/sam/useSamAccess";
import {
  AI_REPORT_MODELS,
  DEFAULT_AI_REPORT_MODEL,
  aiReportModelName,
  type AiReportModelId,
} from "@/shared/audit-ai-report";
import { AuditStatus } from "@/shared/audit-status";
import type { ErrorCode } from "@/shared/error-codes";

/**
 * The AI analysis of the audit: what to analyse (a summary, with its model,
 * or every page, always on Quick), the button that runs it, and the free
 * prompt beside it. On hosted it says what the run takes from the AI pages
 * and what is left, with the packs' prices beside it (a guest signs in with
 * Google to buy). Run asks once more, naming the model, the pages and the
 * cost, before anything is sent. Used above the results and at the top of
 * the AI report tab.
 */
export function AiRunPanel({
  projectId,
  data,
  stoppedEarly,
  hosted,
  guest,
  heading: Heading,
  title,
  done,
  needsKey = false,
  canRun,
  blockedText,
  pending,
  errorCode,
  sitePages,
  siteTotal,
  balance,
  onRun,
}: {
  projectId: string;
  data: AuditResultsData;
  stoppedEarly: boolean;
  hosted: boolean;
  /** Signed in as a guest: the AI analysis is paid, so it starts with
   *  signing in, which brings this audit along. */
  guest: boolean;
  heading: "h2" | "h3";
  title: string;
  /** What exists already (a report, checked pages), each with its way in. */
  done?: { key: string; text: ReactNode; onView?: () => void }[];
  /** No OpenRouter key on this deployment: only the free path is offered. */
  needsKey?: boolean;
  /** False while the OpenRouter key is checked, or couldn't be. */
  canRun: boolean;
  /** Why Run is off, when it is. */
  blockedText?: string;
  pending: boolean;
  errorCode: ErrorCode | null;
  /** Pages a whole-site run would check; null while unknown. */
  sitePages: number | null;
  siteTotal: number | null;
  /** The AI pages left to spend, hosted; null while unknown or self-hosted. */
  balance: number | null;
  onRun: (model: AiReportModelId, scope: AiScope) => void;
}) {
  const [model, setModel] = useState<AiReportModelId>(DEFAULT_AI_REPORT_MODEL);
  const [picked, setPicked] = useState<AiScope>("site");
  const [confirming, setConfirming] = useState(false);
  const google = useGuestGoogleSignIn();
  const canBuy = useCanManageBilling();
  const prices = useRef<HTMLDivElement>(null);
  // Every page is offered only while some page is left to check.
  const scope: AiScope = sitePages ? picked : "summary";
  const run = describeAiRun({ scope, model, sitePages, hosted, balance });
  const outOfPages = errorCode === "INSUFFICIENT_CREDITS";
  const showPrices = hosted && !needsKey;
  const runLabel =
    scope === "site"
      ? run.action
      : errorCode && !outOfPages
        ? "Try again"
        : "Run AI analysis";

  return (
    <div className="o-airun">
      <SparkleIcon className="o-airun-ic" weight="fill" aria-hidden />
      <div className="o-airun-main" data-prices={showPrices ? "" : undefined}>
        <div className="o-airun-body">
          <Heading>{title}</Heading>
          {done?.map((item) => (
            <div key={item.key} className="o-airun-done">
              <CheckCircleIcon weight="fill" aria-hidden />
              <span>{item.text}</span>
              {item.onView ? (
                <Btn size="sm" onClick={item.onView}>
                  View AI report
                </Btn>
              ) : null}
            </div>
          ))}
          {needsKey ? (
            <p>
              It runs on an OpenRouter key, and this deployment has none. Set{" "}
              <code>OPENROUTER_API_KEY</code> in <code>.env.local</code>, then
              restart YummySEO; the{" "}
              <Link className="o-link" {...guideLink("openrouter-api-key")}>
                setup guide
              </Link>{" "}
              has the steps. Until then, copy the prompt into your own AI.
            </p>
          ) : guest ? null : (
            <>
              {hosted ? null : (
                <p>
                  It runs on your OpenRouter key, at OpenRouter&apos;s prices.
                </p>
              )}
              <AiScopePicker
                value={scope}
                onChange={setPicked}
                summaryCost={run.summaryCost}
                siteCost={run.siteCost}
                sitePages={sitePages}
                siteTotal={siteTotal}
                disabled={pending}
              />
              {scope === "summary" ? (
                <AiModelPicker
                  value={model}
                  onChange={setModel}
                  hosted={hosted}
                  disabled={pending}
                />
              ) : null}
            </>
          )}
          <div className="o-airun-actions">
            {needsKey ? null : guest ? (
              <GuestGoogleButton google={google}>
                Continue with Google
              </GuestGoogleButton>
            ) : run.short ? (
              canBuy ? (
                // The packs are in the table: beside this on a wide card,
                // under it on a phone.
                <Btn
                  variant="primary"
                  onClick={() =>
                    prices.current?.querySelector("button")?.focus()
                  }
                >
                  Buy AI analysis
                </Btn>
              ) : null
            ) : (
              <Btn
                variant="primary"
                pending={pending}
                disabled={!canRun}
                onClick={() => setConfirming(true)}
              >
                {runLabel}
                {/* Hosted, the line under the buttons says what it takes. */}
                {hosted ? null : (
                  <span className="o-airun-cost">
                    {" · "}
                    {run.cost}
                  </span>
                )}
              </Btn>
            )}
            <AuditPromptButton
              projectId={projectId}
              data={data}
              stoppedEarly={stoppedEarly}
              label="Copy prompt for your own AI"
              size="md"
            />
          </div>
          {guest && google.error ? (
            <p className="o-bad-text o-airun-error" role="alert">
              {google.error}
            </p>
          ) : null}
          {hosted && !guest && !needsKey ? (
            <AiPagesStatus
              scope={scope}
              needed={run.needed}
              balance={balance}
              outOfPages={outOfPages}
            />
          ) : null}
          {!canRun && blockedText && !needsKey && !guest ? (
            <p className="o-airun-note">{blockedText}</p>
          ) : null}
          {errorCode && !outOfPages ? (
            <p className="o-bad-text o-airun-error" role="alert">
              {failureText(errorCode)}
              {hosted ? " No pages were taken." : null}
            </p>
          ) : null}
        </div>
        {showPrices ? (
          <div ref={prices} className="o-airun-prices">
            <PagePrices buy={!guest} />
          </div>
        ) : null}
      </div>
      {confirming ? (
        <ConfirmAction
          className="o-area-audit-pop"
          title={
            scope === "site" ? "Check every page?" : "Run the AI analysis?"
          }
          confirmLabel={`${run.action} · ${run.cost}`}
          tone="default"
          onClose={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            onRun(model, scope);
          }}
        >
          {run.sends}{" "}
          {hosted
            ? `It uses ${run.cost}, taken only for what gets done.`
            : `It costs ${run.cost} on your OpenRouter key.`}{" "}
          {scope === "site"
            ? "Once it starts it runs to the end; you can reload or close this page."
            : done?.some((item) => item.key === "report")
              ? "The new report replaces the current one."
              : "It takes about a minute, and keeps going if you reload or close this page."}
        </ConfirmAction>
      ) : null}
    </div>
  );
}

/**
 * The AI analysis offer, and it never hides: above the results once an
 * audit finishes, and at the top of the AI report tab (`embedded`). It
 * says what exists (a report, pages checked), follows a run (writing, or
 * pages checked so far, read from the server) and offers a new one. A
 * finished hosted audit gets its free AI check of a few pages on its own;
 * every paid run waits until the person picks what to analyse and a model,
 * presses Run and confirms.
 */
export function AiOffer({
  projectId,
  data,
  stoppedEarly,
  onView,
  embedded = false,
}: {
  projectId: string;
  data: AuditResultsData;
  stoppedEarly: boolean;
  /** Opens the AI report tab; absent on the tab itself. */
  onView?: () => void;
  embedded?: boolean;
}) {
  const auditId = data.audit.id;
  const { hosted, state, generate, writing, errorCode } = useAiReport(
    projectId,
    auditId,
  );
  const pages = usePageReviews(projectId, auditId);
  useFreeAiCheck(projectId, auditId, {
    complete: data.audit.status === AuditStatus.Completed,
    rows: pages.reviews.data,
  });
  const access = useSamAccess(projectId);
  const guest = useIsGuestSession();
  // A guest signs in before any paid run, so has no pages to show.
  const aiPages = useQuery({
    ...aiPagesQueryOptions(),
    enabled: hosted && !guest,
  });
  // The model this card started, to name while it writes.
  const [ran, setRan] = useState<AiReportModelId | null>(null);
  // A plain function, not a component: a component made in render would
  // remount the panel (and lose the picked model) on every render.
  const wrap = (children: ReactNode) =>
    embedded ? (
      <div className="o-aioffer-embedded">
        {children}
        <SiteRunStatus running={Boolean(pages.run)} />
      </div>
    ) : (
      <section
        className="o-panel o-thick o-cast o-aioffer"
        aria-label="AI analysis"
      >
        {children}
        <SiteRunStatus running={Boolean(pages.run)} />
      </section>
    );

  if (!state) return null;

  if (writing) {
    return wrap(
      <div className="o-aioffer-line" role="status">
        <Spinner />
        <p>
          <b>Writing your AI report</b>
          {ran ? ` with ${AI_REPORT_MODELS[ran].name}` : null}. It takes about a
          minute and keeps going if you reload or close this page.
        </p>
        {onView ? (
          <Btn size="sm" variant="quiet" onClick={onView}>
            Open AI report
          </Btn>
        ) : null}
      </div>,
    );
  }

  if (pages.run) {
    return wrap(
      <SiteRunLine run={pages.run} free={pages.freeCheck} onView={onView} />,
    );
  }

  const rows = pages.reviews.data ?? null;
  const checked = rows?.filter((row) => row.review).length ?? 0;
  const withProblems =
    rows?.filter((row) => (row.review?.findings.length ?? 0) > 0).length ?? 0;
  const ready = state.status === "ready" ? state : null;
  const done: { key: string; text: ReactNode; onView?: () => void }[] = [];
  if (ready) {
    done.push({
      key: "report",
      text: (
        <>
          <b>Summary done.</b> Written {formatStartedAt(ready.generatedAt)}
          {ready.model ? ` with ${aiReportModelName(ready.model)}` : null}.
          {ready.stale
            ? " The audit has changed since, so it may be out of date."
            : null}
        </>
      ),
      onView,
    });
  }
  if (rows && checked > 0) {
    done.push({
      key: "site",
      text: (
        <>
          <b>
            {pages.freeCheck ? "Free AI check of " : null}
            {checked} of {rows.length} pages
            {pages.freeCheck ? "." : " checked."}
          </b>{" "}
          {withProblems} {withProblems === 1 ? "has" : "have"} problems to fix.
        </>
      ),
      onView,
    });
  }

  return wrap(
    <AiRunPanel
      projectId={projectId}
      data={data}
      stoppedEarly={stoppedEarly}
      hosted={hosted}
      guest={guest}
      heading={embedded ? "h3" : "h2"}
      // The free check alone still leaves the question open.
      title={
        ready || (checked > 0 && !pages.freeCheck)
          ? "AI analysis"
          : "Want AI analysis?"
      }
      done={done}
      needsKey={access.status === "setup"}
      canRun={access.status === "ready"}
      blockedText={
        access.status === "error"
          ? "Couldn't check the OpenRouter key. Reload the page to try again."
          : undefined
      }
      pending={generate.isPending || pages.starting}
      errorCode={
        pages.errorCode ??
        errorCode ??
        (state.status === "failed" ? state.errorCode : null)
      }
      sitePages={rows ? pages.pending.length : null}
      siteTotal={rows ? rows.length : null}
      balance={aiPages.data?.balance ?? null}
      onRun={(model, scope) => {
        if (scope === "site") {
          pages.start();
          return;
        }
        setRan(model);
        generate.mutate({
          model,
          replacing: ready ? ready.generatedAt : null,
        });
      }}
    />,
  );
}
