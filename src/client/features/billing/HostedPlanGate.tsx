import { useQuery } from "@tanstack/react-query";
import { billingAccountQueryOptions } from "@/client/features/billing/billingAccountQuery";
import { dataforseoAccessQueryOptions } from "@/client/features/seo-data/dataforseoAccessQuery";
import { isHostedClientAuthMode } from "@/lib/auth-mode";
import type { PlanStatus } from "@/shared/billing";
import { LAUNCHED } from "@/shared/launch";

// The single client-side plan gate. It is a UX layer only: the server enforces
// every paid-plan limit before it spends anything.
export function useHostedPlanGate(): "loading" | PlanStatus {
  // Self-hosted has no Autumn customer and resolves to the paid tier on the
  // server, so only hosted mode looks up the plan. Without plans
  // (src/shared/launch.ts) every hosted account is on the free tier, as the
  // server's audit limits are, and there is no Autumn to ask.
  const isHostedMode = isHostedClientAuthMode();
  const accountQuery = useQuery({
    ...billingAccountQueryOptions(),
    enabled: isHostedMode && LAUNCHED.plans,
  });

  if (!isHostedMode) return "paid";
  if (!LAUNCHED.plans) return "free";
  if (accountQuery.isPending) return "loading";
  // Fails closed: an account that failed to load resolves to "free".
  return accountQuery.data?.planStatus ?? "free";
}

/**
 * The plan gate for features that run on DataForSEO data. A workspace on its
 * own DataForSEO key pays DataForSEO directly, so the server lets it past the
 * paid-plan check; this mirrors that.
 */
export function useDataPlanGate(): "loading" | PlanStatus {
  const planStatus = useHostedPlanGate();
  const access = useQuery({
    ...dataforseoAccessQueryOptions(),
    enabled: planStatus !== "paid",
  });
  if (planStatus === "paid") return "paid";
  if (access.data?.source === "workspace") return "paid";
  if (planStatus === "loading" || access.isPending) return "loading";
  return planStatus;
}
