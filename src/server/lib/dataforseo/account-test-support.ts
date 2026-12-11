import type * as Account from "@/server/lib/dataforseo/account";
import { dataforseoNotConfigured } from "@/server/lib/dataforseo/accountScope";
import { hasDataforseoAccess } from "@/server/lib/provider-access";
import { isHostedServerAuthMode } from "@/server/lib/runtime-env";

/**
 * Stands in for dataforseo/account.ts in tests of code that uses it: no
 * workspace has saved its own key, so every call is on the deployment's key,
 * metered where the (mocked) auth mode is hosted, and locked where the
 * (mocked) env has no key. account.test.ts covers how the real module
 * chooses. Use it as
 *
 *   vi.mock("@/server/lib/dataforseo/account", async () =>
 *     (await import("@/server/lib/dataforseo/account-test-support"))
 *       .deploymentDataforseoAccount());
 */
export function deploymentDataforseoAccount({
  hasKey,
}: {
  /** Whether the deployment holds a key. Unset: what the (mocked) env says. */
  hasKey?: boolean;
} = {}): typeof Account {
  const platform = async () => ({
    kind: "platform" as const,
    metered: await isHostedServerAuthMode(),
  });
  const source = async () =>
    (hasKey ?? (await hasDataforseoAccess()))
      ? ("platform" as const)
      : ("none" as const);
  return {
    withDataforseoOrganization: (_organizationId, fn) => fn(),
    withDataforseoAccount: (_organizationId, _ref, fn) => fn(),
    withUnsavedDataforseoKey: (_authorization, fn) => fn(),
    dataforseoAccountFor: platform,
    requireDataforseoAccountFor: platform,
    dataforseoAccessSourceFor: source,
    hasDataforseoAccessFor: async () => (await source()) !== "none",
    assertDataforseoAccessFor: async () => {
      if ((await source()) === "none") throw dataforseoNotConfigured();
    },
    usesWorkspaceDataforseoKey: async () => false,
    dataforseoReceiptScope: async () => undefined,
    pinDataforseoAccount: async () => ({ kind: "platform" }),
  };
}
