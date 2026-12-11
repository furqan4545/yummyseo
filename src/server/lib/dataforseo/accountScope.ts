import { AsyncLocalStorage } from "node:async_hooks";
import { AppError } from "@/server/lib/errors";
import { getDataforseoFetch } from "@/server/lib/provider-access";
import { DATAFORSEO_NOT_CONFIGURED_MESSAGE } from "@/shared/dataforseo-access";

// The DataForSEO account the current request, tool call or Workflow step
// uses, as account.ts chose it. A leaf module: the transport (core.ts) reads
// it on every call, and must not load the database to do so.

export type DataforseoAccount =
  | { kind: "platform"; metered: boolean }
  | { kind: "workspace"; keyId: string; authorization: string };

export interface AccountScope {
  organizationId: string;
  account: () => Promise<DataforseoAccount | null>;
}

export const accountScopes = new AsyncLocalStorage<AccountScope>();

export function dataforseoNotConfigured() {
  return new AppError(
    "DATAFORSEO_NOT_CONFIGURED",
    DATAFORSEO_NOT_CONFIGURED_MESSAGE,
  );
}

/**
 * The fetch the current scope's calls go out on, and whether it carries a
 * workspace's own key (so DataForSEO's refusals are that workspace's to fix).
 * Code outside any scope (scripts) uses the deployment's key.
 */
export async function getScopedDataforseoFetch(): Promise<{
  fetch: typeof fetch;
  workspaceKey: boolean;
}> {
  const scope = accountScopes.getStore();
  const account = scope ? await scope.account() : undefined;
  if (account === null) throw dataforseoNotConfigured();
  if (account?.kind !== "workspace") {
    return { fetch: await getDataforseoFetch(), workspaceKey: false };
  }
  const authorization = `Basic ${account.authorization}`;
  return {
    fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      headers.set("Authorization", authorization);
      return fetch(input, { ...init, headers });
    },
    workspaceKey: true,
  };
}
