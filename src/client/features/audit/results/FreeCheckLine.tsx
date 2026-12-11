import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Btn, ConfirmAction } from "@/client/components/optic";
import { describeAiRun } from "@/client/features/audit/results/AiRunCost";
import { usePageReviews } from "@/client/features/audit/results/usePageReviews";
import {
  GuestGoogleButton,
  useGuestGoogleSignIn,
  useIsGuestSession,
} from "@/client/features/auth/GuestSignIn";
import { aiPagesQueryOptions } from "@/client/features/billing/aiPagesQuery";
import { PagePrices } from "@/client/features/billing/PagePrices";
import { isHostedClientAuthMode } from "@/lib/auth-mode";
import { PAGE_REVIEW_MODEL } from "@/shared/audit-ai-report";

/**
 * Over the pages the free AI check covered: how many of the site's they are,
 * and the way to the rest. A guest signs in with Google first; signed in,
 * the paid check of every page left runs after a confirm, or the packs open
 * when the AI pages fall short. The pages already checked are not checked,
 * or charged, again.
 */
export function FreeCheckLine({
  projectId,
  auditId,
}: {
  projectId: string;
  auditId: string;
}) {
  const hosted = isHostedClientAuthMode();
  const guest = useIsGuestSession();
  const google = useGuestGoogleSignIn();
  const pages = usePageReviews(projectId, auditId);
  const aiPages = useQuery({
    ...aiPagesQueryOptions(),
    enabled: hosted && !guest,
  });
  const [confirming, setConfirming] = useState(false);
  const [buying, setBuying] = useState(false);
  const rows = pages.reviews.data ?? [];
  if (!pages.freeCheck || pages.running) return null;

  const checked = rows.filter((row) => row.review).length;
  const total = rows.length;
  const run = describeAiRun({
    scope: "site",
    model: PAGE_REVIEW_MODEL,
    sitePages: pages.pending.length,
    hosted,
    balance: aiPages.data?.balance ?? null,
  });
  const analyzeAll = `Analyze all ${total} pages`;
  const error =
    guest && google.error
      ? google.error
      : pages.errorCode === "INSUFFICIENT_CREDITS"
        ? "Not enough AI pages for this run. Buy a pack to run it."
        : pages.errorCode
          ? "The check couldn't start. Try again in a moment."
          : null;

  return (
    <div className="o-vr-free">
      <div className="o-vr-free-line">
        <p>
          <b>
            Free AI check of {checked} of {total} pages.
          </b>
          {guest ? ` Sign in to analyze all ${total}.` : null}
        </p>
        {guest ? (
          <GuestGoogleButton google={google}>
            Continue with Google
          </GuestGoogleButton>
        ) : run.short ? (
          <Btn
            variant="primary"
            aria-expanded={buying}
            onClick={() => setBuying((open) => !open)}
          >
            Buy AI analysis
          </Btn>
        ) : (
          <Btn
            variant="primary"
            pending={pages.starting}
            // Hosted, the balance says whether to run or to buy first.
            disabled={hosted && aiPages.isPending}
            onClick={() => setConfirming(true)}
          >
            {analyzeAll}
            <span className="o-airun-cost">
              {" · "}
              {run.cost}
            </span>
          </Btn>
        )}
      </div>
      {error ? (
        <p className="o-bad-text" role="alert">
          {error}
        </p>
      ) : null}
      {buying ? <PagePrices buy className="o-vr-free-prices" /> : null}
      {confirming ? (
        <ConfirmAction
          className="o-area-audit-pop"
          title={`${analyzeAll}?`}
          confirmLabel={`${run.action} · ${run.cost}`}
          tone="default"
          onClose={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            pages.start();
          }}
        >
          {run.sends}{" "}
          {hosted
            ? `It uses ${run.cost}, taken only for what gets done.`
            : `It costs ${run.cost} on your OpenRouter key.`}{" "}
          Once it starts it runs to the end; you can reload or close this page.
        </ConfirmAction>
      ) : null}
    </div>
  );
}
