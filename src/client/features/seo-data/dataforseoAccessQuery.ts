import { queryOptions, useQuery } from "@tanstack/react-query";
import { getDataforseoAccess } from "@/serverFunctions/dataforseoKey";

// Switching organization reloads the app, so the cache never holds another
// workspace's answer.
export const dataforseoAccessQueryKey = ["dataforseo-access"] as const;

export function dataforseoAccessQueryOptions() {
  return queryOptions({
    queryKey: dataforseoAccessQueryKey,
    queryFn: () => getDataforseoAccess(),
    staleTime: 60_000,
  });
}

/**
 * Whether SEO data is locked for this workspace: no key of its own and none
 * on the deployment. "loading" until known. A failed check reads as
 * unlocked: the server refuses locked calls anyway, with the same message.
 */
export function useSeoDataLock(): "loading" | "locked" | "open" {
  const access = useQuery(dataforseoAccessQueryOptions());
  if (access.isPending) return "loading";
  return access.data?.source === "none" ? "locked" : "open";
}
