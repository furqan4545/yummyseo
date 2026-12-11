import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { refreshAiPages } from "@/client/features/billing/aiPagesQuery";
import { getErrorCode } from "@/client/lib/error-messages";
import { isHostedClientAuthMode } from "@/lib/auth-mode";
import {
  getAuditPageReviews,
  startAuditAiPreview,
  startAuditPageReview,
} from "@/serverFunctions/audit";
import {
  FREE_AI_PREVIEW_PAGES,
  type AiPageReviewRow,
} from "@/shared/audit-ai-page-review";

/** How often a run's progress is read while it goes. */
const POLL_MS = 3_000;

const isUnfinished = (row: AiPageReviewRow) =>
  row.status === "queued" || row.status === "running";

const reviewsKey = (projectId: string, auditId: string) =>
  ["audit-page-reviews", projectId, auditId] as const;

/**
 * Whether the pages' only review is the free check: a few pages taken, the
 * rest never queued. A paid run queues every page not reviewed yet, so after
 * one no page is left untouched.
 */
export function isFreeCheck(rows: AiPageReviewRow[]) {
  const taken = rows.filter((row) => row.status !== null).length;
  return taken > 0 && taken <= FREE_AI_PREVIEW_PAGES && taken < rows.length;
}

/** A whole-site analysis in progress, read from the pages' saved state. */
export type SiteRun = {
  /** The model's OpenRouter slug. */
  model: string | null;
  total: number;
  done: number;
  failed: number;
};

/**
 * Every page of the audit and what the whole-site AI analysis found on it.
 * A run goes on on the server, so a reload or a closed tab loses nothing:
 * this only starts one, once the person confirmed it, and reads its progress
 * while it goes. It always runs on Quick.
 */
export function usePageReviews(projectId: string, auditId: string) {
  const queryClient = useQueryClient();
  const queryKey = reviewsKey(projectId, auditId);
  const reviews = useQuery({
    queryKey,
    queryFn: () => getAuditPageReviews({ data: { projectId, auditId } }),
    refetchInterval: (query) =>
      query.state.data?.some(isUnfinished) ? POLL_MS : false,
  });
  const start = useMutation({
    mutationFn: () => startAuditPageReview({ data: { projectId, auditId } }),
    // A refusal shows in the offer, with the packs when pages ran short.
    meta: { errorToast: false },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });

  const rows = reviews.data ?? [];
  const unfinished = rows.filter(isUnfinished);
  const run: SiteRun | null =
    unfinished.length > 0
      ? {
          model: unfinished[0]?.model ?? null,
          total: rows.filter((row) => row.status !== null).length,
          done: rows.filter(
            (row) => row.status === "ready" || row.status === "failed",
          ).length,
          failed: rows.filter((row) => row.status === "failed").length,
        }
      : null;
  const running = run !== null;
  const pending = running
    ? []
    : rows.filter((row) => row.status !== "ready").map((row) => row.url);
  const outOfCredits =
    !running && rows.some((row) => row.errorCode === "INSUFFICIENT_CREDITS");
  const errorCode = start.error
    ? (getErrorCode(start.error) ?? "INTERNAL_ERROR")
    : outOfCredits
      ? "INSUFFICIENT_CREDITS"
      : null;

  // The balance changes as a run is charged; read it again once it ends.
  const wasRunning = useRef(running);
  useEffect(() => {
    if (wasRunning.current && !running && isHostedClientAuthMode()) {
      refreshAiPages();
    }
    wasRunning.current = running;
  }, [running]);

  return {
    reviews,
    run,
    running,
    pending,
    /** Only the free check has run: its pages, out of every page. */
    freeCheck: isFreeCheck(rows),
    start: () => start.mutate(),
    starting: start.isPending,
    errorCode,
  };
}

// Audits this page load has asked for their free check, so each is asked once.
const freeCheckAsked = new Set<string>();

/**
 * Asks once for a finished audit's free AI check (a few pages on Quick, never
 * charged) when none of its pages has a review yet. The server starts it at
 * most once per audit and only on hosted, so another tab or a reload asks for
 * nothing new; its progress then shows like any run's.
 */
export function useFreeAiCheck(
  projectId: string,
  auditId: string,
  {
    complete,
    rows,
  }: { complete: boolean; rows: AiPageReviewRow[] | undefined },
) {
  const queryClient = useQueryClient();
  const { mutate } = useMutation({
    mutationFn: () => startAuditAiPreview({ data: { projectId, auditId } }),
    // Nothing to tell: without the free check the offer reads as before.
    meta: { errorToast: false },
    onSuccess: ({ started }) => {
      if (started) {
        void queryClient.invalidateQueries({
          queryKey: reviewsKey(projectId, auditId),
        });
      }
    },
  });
  const untouched =
    rows !== undefined &&
    rows.length > 0 &&
    rows.every((row) => row.status === null);
  useEffect(() => {
    if (!complete || !untouched || !isHostedClientAuthMode()) return;
    if (freeCheckAsked.has(auditId)) return;
    freeCheckAsked.add(auditId);
    mutate();
  }, [complete, untouched, auditId, mutate]);
}
