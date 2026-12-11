import { createServerFn } from "@tanstack/react-start";
import { CrawlerCredentialService } from "@/server/features/audit/services/CrawlerCredentialService";
import { WorkspaceDataforseoKeyService } from "@/server/features/dataforseo-keys/services/WorkspaceDataforseoKeyService";
import { Ga4Service } from "@/server/features/ga4/services/Ga4Service";
import { hasGoogleOAuthConfig } from "@/server/features/google/oauth-config";
import { GscService } from "@/server/features/gsc/services/GscService";
import { hasGoogleMapsKey } from "@/server/features/local-seo/services/GoogleMapsService";
import { getOpenRouterAccess } from "@/server/lib/openrouter";
import {
  getWorkersEnv,
  isHostedServerAuthMode,
} from "@/server/lib/runtime-env";
import { hasOrgPermission } from "@/lib/org-permissions";
import { requireAuthenticatedContext } from "@/serverFunctions/middleware";

/**
 * What the setup guides show as done: the keys this deployment has and the
 * Google accounts the signed-in person connected. Only yes/no, never a value,
 * so every member may read it.
 */
export const getSetupGuideStatus = createServerFn({ method: "GET" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    const [
      dataforseo,
      googleOAuth,
      searchConsole,
      analytics,
      googleMaps,
      crawlerAccess,
    ] = await Promise.all([
      WorkspaceDataforseoKeyService.getStatus(context.organizationId),
      hasGoogleOAuthConfig(),
      GscService.userHasGrant(context.userId),
      Ga4Service.userHasGrant(context.userId),
      hasGoogleMapsKey(),
      CrawlerCredentialService.hasEncryptionKey(),
    ]);
    // Hosted deployments always have OpenRouter (samAccess.ts).
    const openRouter =
      (await isHostedServerAuthMode()) ||
      Boolean(getOpenRouterAccess((await getWorkersEnv()) ?? {}));
    return {
      dataforseo: dataforseo.source !== "none",
      /** This workspace saved its own key (hosted has a platform key too). */
      dataforseoOwnKey: dataforseo.source === "workspace",
      /** A workspace may save its own DataForSEO key (not behind Every App). */
      dataforseoOwnKeys: dataforseo.ownKeysAllowed,
      /** The deployment can store that key: DATAFORSEO_KEYS_SECRET is set. */
      dataforseoKeysStorable: dataforseo.canStoreKeys,
      googleOAuth,
      searchConsoleConnected: searchConsole,
      analyticsConnected: analytics,
      googleMaps,
      openRouter,
      /** Shopify signatures can be saved: CRAWLER_ACCESS_SECRET is set. */
      crawlerAccess,
      /** Owners and admins connect Google and pick each project's property. */
      canManageIntegrations: hasOrgPermission(context.role, {
        integration: ["manage"],
      }),
    };
  });

export type SetupGuideStatus = Awaited<ReturnType<typeof getSetupGuideStatus>>;
