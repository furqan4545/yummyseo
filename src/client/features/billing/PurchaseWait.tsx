import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Spinner } from "@/client/components/optic";
import {
  aiPagesQueryOptions,
  checkoutPending,
  checkoutStartedAt,
} from "@/client/features/billing/aiPagesQuery";
import { aiPagesText } from "@/shared/ai-pages";

/**
 * Back from paying at Stripe: a line while the pages are on their way (its
 * webhook adds them a few seconds later), then a toast when they land.
 */
export function PurchaseWait({ className }: { className?: string }) {
  const query = useQuery(aiPagesQueryOptions());
  // The checkout this page waits on, read once when it opens.
  const [since] = useState(checkoutStartedAt);
  const newest = query.data?.purchases[0];
  const landedPages =
    since !== null && newest !== undefined && newest.createdAt > since
      ? newest.pages
      : null;
  // Read on each poll, so the line goes once the wait runs out.
  const waiting =
    query.dataUpdatedAt > 0 && checkoutPending(since, newest?.createdAt);

  useEffect(() => {
    if (landedPages === null) return;
    toast.success(`${aiPagesText(landedPages)} added`, {
      id: "ai-pages-added",
    });
  }, [landedPages]);

  return (
    <>
      <span className="o-sr" role="status">
        {waiting ? "Adding your AI pages." : ""}
      </span>
      {waiting ? (
        <p className={className}>
          <Spinner size="xs" />
          Adding your AI pages. Stripe confirms in a few seconds.
        </p>
      ) : null}
    </>
  );
}
