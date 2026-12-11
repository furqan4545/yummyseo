import { queryOptions } from "@tanstack/react-query";
import { isEveryAppClientAuthMode } from "@/lib/auth-mode";
import {
  getSetupGuideStatus,
  type SetupGuideStatus,
} from "@/serverFunctions/setupGuides";

/** What is already set up, for the guides' status and their done parts. */
export function setupGuideStatusQueryOptions() {
  return queryOptions({
    queryKey: ["setupGuideStatus"],
    queryFn: () => getSetupGuideStatus(),
    staleTime: 30 * 1000,
  });
}

/**
 * Used when the status can't load: nothing counts as done, so every part
 * shows its steps, and each guide takes the path most deployments need.
 */
export function unknownSetupGuideStatus(): SetupGuideStatus {
  return {
    dataforseo: false,
    dataforseoOwnKey: false,
    dataforseoOwnKeys: !isEveryAppClientAuthMode(),
    dataforseoKeysStorable: true,
    googleOAuth: false,
    searchConsoleConnected: false,
    analyticsConnected: false,
    googleMaps: false,
    openRouter: false,
    crawlerAccess: false,
    canManageIntegrations: true,
  };
}
