import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { fmtInt } from "@/client/components/optic/format";
import { useCrawlQuota } from "@/client/features/audit/shared";
import { useIsGuestSession } from "@/client/features/auth/GuestSignIn";
import { aiPagesQueryOptions } from "@/client/features/billing/aiPagesQuery";
import { formatCrawlQuotaReset } from "@/shared/audit-limits";

/** Below this share of the month's free pages, the meter turns amber. */
const LOW_SHARE = 0.1;

/**
 * The sidebar's running totals, on every screen: the free pages crawled this
 * month against the quota, what's left and when it resets, and (signed in)
 * the AI pages left to spend. Renders nothing on a plan without a quota.
 */
export function UsageMeter({ projectId }: { projectId: string }) {
  const quota = useCrawlQuota(projectId).data ?? null;
  const isGuest = useIsGuestSession();
  const aiPages = useQuery({ ...aiPagesQueryOptions(), enabled: !isGuest });
  if (!quota) return null;

  // A running audit holds its whole page limit until it finishes, so what's
  // left can be less than what isn't used yet.
  const held = Math.max(0, quota.limit - quota.used - quota.remaining);
  const percent = (pages: number) =>
    quota.limit > 0
      ? Math.min(100, Math.round((pages / quota.limit) * 100))
      : 100;
  const usedPercent = percent(quota.used);
  const heldPercent = Math.min(100 - usedPercent, percent(held));
  const tone =
    quota.used >= quota.limit
      ? "empty"
      : quota.remaining / quota.limit <= LOW_SHARE
        ? "low"
        : "ok";
  const resets = formatCrawlQuotaReset(new Date(quota.resetsAt));
  const left =
    quota.remaining === 0 ? "None left" : `${fmtInt(quota.remaining)} left`;
  const heldText = `${fmtInt(held)} held by a running audit`;

  return (
    <section
      aria-labelledby="usage-meter-title"
      className="mx-3 mb-2 rounded-lg border border-sidebar-border bg-sidebar-accent/30 px-3 py-2.5"
    >
      <p id="usage-meter-title" className="text-xs text-sidebar-foreground/60">
        Free pages this month
      </p>
      <p className="mt-0.5 text-sm font-semibold text-sidebar-foreground tabular-nums">
        {fmtInt(quota.used)}
        <span className="font-normal text-sidebar-foreground/60">
          {" "}
          / {fmtInt(quota.limit)}
        </span>
      </p>
      <div
        role="meter"
        aria-label="Free pages used this month"
        aria-valuemin={0}
        aria-valuemax={quota.limit}
        aria-valuenow={quota.used}
        aria-valuetext={`${fmtInt(quota.used)} of ${fmtInt(quota.limit)} used, ${left.toLowerCase()}${held > 0 ? `, ${heldText}` : ""}`}
        className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-sidebar-border"
      >
        <div
          className={cn(
            "h-full",
            held > 0 ? null : "rounded-r-full",
            tone === "empty"
              ? "bg-destructive"
              : tone === "low"
                ? "bg-warning"
                : "bg-primary",
          )}
          style={{ width: `${usedPercent}%` }}
        />
        {heldPercent > 0 ? (
          <div
            className="h-full rounded-r-full"
            style={{
              width: `${heldPercent}%`,
              background: "var(--o-accent-tint)",
              boxShadow: "inset 0 0 0 1px var(--o-accent-line)",
            }}
          />
        ) : null}
      </div>
      <p className="mt-1.5 text-xs text-sidebar-foreground/60 tabular-nums">
        {left} · resets {resets}
      </p>
      {held > 0 ? (
        <p className="text-xs text-sidebar-foreground/60 tabular-nums">
          {heldText}
        </p>
      ) : null}
      {!isGuest && aiPages.data ? (
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-sidebar-border pt-2 text-xs">
          <span className="text-sidebar-foreground/60">
            AI pages{" "}
            <b className="font-semibold text-sidebar-foreground tabular-nums">
              {fmtInt(aiPages.data.balance)}
            </b>
          </span>
          <Link
            to="/billing"
            className="font-medium text-sidebar-foreground underline-offset-2 hover:underline"
          >
            Buy AI analysis
          </Link>
        </div>
      ) : null}
    </section>
  );
}
