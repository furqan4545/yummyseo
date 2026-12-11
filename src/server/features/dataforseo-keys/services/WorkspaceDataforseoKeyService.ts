import { WorkspaceDataforseoKeyRepository } from "@/server/features/dataforseo-keys/repositories/WorkspaceDataforseoKeyRepository";
import {
  canStoreWorkspaceKeys,
  sealWorkspaceKey,
} from "@/server/features/dataforseo-keys/workspaceKeySecret";
import {
  dataforseoAccessSourceFor,
  withDataforseoOrganization,
  withUnsavedDataforseoKey,
} from "@/server/lib/dataforseo/account";
import { fetchUserData } from "@/server/lib/dataforseo/appendix";
import { asAppError } from "@/server/lib/errors";
import {
  isEveryAppServerAuthMode,
  isHostedServerAuthMode,
} from "@/server/lib/runtime-env";
import type { DataforseoAccessSource } from "@/shared/dataforseo-access";

/** What a member's client is told. Never the key itself. */
export interface DataforseoAccessStatus {
  source: DataforseoAccessSource;
  /** Calls on the deployment's key are charged to the plan's credits. */
  metered: boolean;
  /** Workspaces can bring their own key here (not behind Every App). */
  ownKeysAllowed: boolean;
  /** DATAFORSEO_KEYS_SECRET is set, so a key can be saved. */
  canStoreKeys: boolean;
  key: { login: string; savedAt: string } | null;
}

async function getStatus(
  organizationId: string,
): Promise<DataforseoAccessStatus> {
  const ownKeysAllowed = !(await isEveryAppServerAuthMode());
  const [source, row, hosted, canStoreKeys] = await Promise.all([
    dataforseoAccessSourceFor(organizationId),
    ownKeysAllowed
      ? WorkspaceDataforseoKeyRepository.findForOrganization(organizationId)
      : null,
    isHostedServerAuthMode(),
    canStoreWorkspaceKeys(),
  ]);
  return {
    source,
    metered: source === "platform" && hosted,
    ownKeysAllowed,
    canStoreKeys,
    key: row ? { login: row.login, savedAt: row.createdAt } : null,
  };
}

/**
 * The balance left on the workspace's own DataForSEO account, from
 * DataForSEO's free account endpoint; null when it has no key of its own.
 */
async function getOwnBalance(
  organizationId: string,
): Promise<{ balanceUsd: number | null } | null> {
  if ((await dataforseoAccessSourceFor(organizationId)) !== "workspace") {
    return null;
  }
  const account = await withDataforseoOrganization(organizationId, () =>
    fetchUserData(),
  );
  return { balanceUsd: account?.money?.balance ?? null };
}

// A key is base64("login:password"), as DataForSEO's Basic auth takes it.
function encodeKey(login: string, password: string): string {
  const bytes = new TextEncoder().encode(`${login}:${password}`);
  return btoa(String.fromCharCode(...bytes));
}

type SaveResult =
  | { ok: true; status: DataforseoAccessStatus }
  | { ok: false; problem: "rejected" | "unreachable" };

/**
 * Checks the login with DataForSEO before storing it, so a typo shows next to
 * the form instead of failing every page later. DataForSEO answers the account
 * endpoint for free.
 */
async function saveKey(input: {
  organizationId: string;
  userId: string;
  login: string;
  password: string;
}): Promise<SaveResult> {
  const key = encodeKey(input.login, input.password);
  // Refuse before calling DataForSEO when the key couldn't be stored anyway.
  const encryptedKey = await sealWorkspaceKey(key);
  try {
    await withUnsavedDataforseoKey(key, () => fetchUserData());
  } catch (error) {
    const code = asAppError(error)?.code;
    if (code === "DATAFORSEO_KEY_INVALID")
      return { ok: false, problem: "rejected" };
    console.warn("dataforseo-key.check failed", {
      event: "dataforseo-key.check-failed",
      code,
    });
    return { ok: false, problem: "unreachable" };
  }
  await WorkspaceDataforseoKeyRepository.upsert({
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    login: input.login,
    encryptedKey,
    createdByUserId: input.userId,
  });
  return { ok: true, status: await getStatus(input.organizationId) };
}

async function removeKey(
  organizationId: string,
): Promise<DataforseoAccessStatus> {
  await WorkspaceDataforseoKeyRepository.remove(organizationId);
  return getStatus(organizationId);
}

export const WorkspaceDataforseoKeyService = {
  getStatus,
  getOwnBalance,
  saveKey,
  removeKey,
} as const;
