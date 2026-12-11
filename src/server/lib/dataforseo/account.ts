import { WorkspaceDataforseoKeyRepository } from "@/server/features/dataforseo-keys/repositories/WorkspaceDataforseoKeyRepository";
import { openWorkspaceKey } from "@/server/features/dataforseo-keys/workspaceKeySecret";
import {
  accountScopes,
  dataforseoNotConfigured,
  type AccountScope,
  type DataforseoAccount,
} from "@/server/lib/dataforseo/accountScope";
import { AppError } from "@/server/lib/errors";
import { hasDataforseoAccess } from "@/server/lib/provider-access";
import {
  isEveryAppServerAuthMode,
  isHostedServerAuthMode,
} from "@/server/lib/runtime-env";
import type { DataforseoAccessSource } from "@/shared/dataforseo-access";

// Whose DataForSEO account a workspace's calls use. A workspace that saved its
// own key (Settings, SEO data) uses that account and is never charged
// credits. Otherwise it uses the deployment's key: on plan credits where the
// deployment bills (hosted), free elsewhere. With neither, SEO data is locked
// and calls fail with DATAFORSEO_NOT_CONFIGURED.
//
// The account is chosen once per scope and every call in the scope uses it, so
// the meter's charge decision and the key on the request come from one read.
// Server functions and MCP tools open a scope for their organization; the
// metered client opens one for its customer; a Workflow pins the account it
// posted tasks with, so its later reads use the same one (DataForSEO tasks
// belong to the account that posted them). Code outside any scope (scripts)
// uses the deployment's key.

/** The account a run posted with, kept in Workflow state. Never the key. */
export type DataforseoAccountRef =
  | { kind: "platform" }
  | { kind: "workspace"; keyId: string };

async function platformAccount(): Promise<DataforseoAccount | null> {
  if (!(await hasDataforseoAccess())) return null;
  return { kind: "platform", metered: await isHostedServerAuthMode() };
}

async function workspaceAccount(row: {
  id: string;
  encryptedKey: string;
}): Promise<DataforseoAccount> {
  const authorization = await openWorkspaceKey(row.encryptedKey);
  if (!authorization) {
    // Never fall back to the deployment's key: that would bill the platform
    // for a workspace that chose to pay DataForSEO itself.
    throw new AppError(
      "DATAFORSEO_KEY_INVALID",
      "This server can no longer read the workspace's saved DataForSEO key. The workspace owner can save it again in Settings, SEO data.",
    );
  }
  return { kind: "workspace", keyId: row.id, authorization };
}

async function resolveAccount(
  organizationId: string,
): Promise<DataforseoAccount | null> {
  // Behind an Every App gateway the gateway holds the key.
  if (await isEveryAppServerAuthMode()) return platformAccount();
  const row =
    await WorkspaceDataforseoKeyRepository.findForOrganization(organizationId);
  return row ? workspaceAccount(row) : platformAccount();
}

async function pinnedAccount(
  organizationId: string,
  ref: DataforseoAccountRef,
): Promise<DataforseoAccount | null> {
  if (ref.kind === "platform") return platformAccount();
  const row = await WorkspaceDataforseoKeyRepository.findById(
    organizationId,
    ref.keyId,
  );
  if (!row) {
    throw new AppError(
      "DATAFORSEO_KEY_INVALID",
      "The workspace's DataForSEO key was changed or removed while this run was in progress, so its results can't be collected. Run it again.",
    );
  }
  return workspaceAccount(row);
}

function scopeFor(
  organizationId: string,
  resolve: () => Promise<DataforseoAccount | null>,
): AccountScope {
  let account: Promise<DataforseoAccount | null> | undefined;
  return { organizationId, account: () => (account ??= resolve()) };
}

function inOrganizationScope<T>(
  organizationId: string,
  fn: (scope: AccountScope) => T,
): T {
  const current = accountScopes.getStore();
  if (current?.organizationId === organizationId) return fn(current);
  const scope = scopeFor(organizationId, () => resolveAccount(organizationId));
  return accountScopes.run(scope, () => fn(scope));
}

/** Runs `fn` with the organization's DataForSEO account, chosen on first use. */
export function withDataforseoOrganization<T>(
  organizationId: string,
  fn: () => T,
): T {
  return inOrganizationScope(organizationId, () => fn());
}

/** Runs `fn` on the account a Workflow pinned with pinDataforseoAccount. */
export function withDataforseoAccount<T>(
  organizationId: string,
  ref: DataforseoAccountRef,
  fn: () => T,
): T {
  return accountScopes.run(
    scopeFor(organizationId, () => pinnedAccount(organizationId, ref)),
    fn,
  );
}

/** Runs `fn` on a key that isn't saved yet, to check it with DataForSEO. */
export function withUnsavedDataforseoKey<T>(
  authorization: string,
  fn: () => T,
): T {
  const account: DataforseoAccount = {
    kind: "workspace",
    keyId: "unsaved",
    authorization,
  };
  return accountScopes.run(
    { organizationId: "", account: () => Promise.resolve(account) },
    fn,
  );
}

/** The organization's account (the scope's, when it is in one), or null. */
export function dataforseoAccountFor(
  organizationId: string,
): Promise<DataforseoAccount | null> {
  return inOrganizationScope(organizationId, (scope) => scope.account());
}

/** As dataforseoAccountFor, but SEO data being locked is an error. */
export async function requireDataforseoAccountFor(
  organizationId: string,
): Promise<DataforseoAccount> {
  const account = await dataforseoAccountFor(organizationId);
  if (!account) throw dataforseoNotConfigured();
  return account;
}

/**
 * Where the organization's SEO data comes from, without decrypting anything:
 * for showing locks and refusing work before it starts.
 */
export async function dataforseoAccessSourceFor(
  organizationId: string,
): Promise<DataforseoAccessSource> {
  if (
    !(await isEveryAppServerAuthMode()) &&
    (await WorkspaceDataforseoKeyRepository.findForOrganization(organizationId))
  )
    return "workspace";
  return (await hasDataforseoAccess()) ? "platform" : "none";
}

export async function hasDataforseoAccessFor(
  organizationId: string,
): Promise<boolean> {
  return (await dataforseoAccessSourceFor(organizationId)) !== "none";
}

/** Refuses work that needs SEO data before it starts. */
export async function assertDataforseoAccessFor(
  organizationId: string,
): Promise<void> {
  if (!(await hasDataforseoAccessFor(organizationId)))
    throw dataforseoNotConfigured();
}

/** Whether the organization's calls use its own key (and cost no credits). */
export async function usesWorkspaceDataforseoKey(
  organizationId: string,
): Promise<boolean> {
  return (await dataforseoAccountFor(organizationId))?.kind === "workspace";
}

/**
 * The workspace key the organization's calls use, to keep receipts of posted
 * tasks apart (undefined on the deployment's key). A task belongs to the
 * account that posted it, so after a workspace saves or removes its own key
 * the same query posts afresh instead of polling a task the key can't read.
 */
export async function dataforseoReceiptScope(
  organizationId: string,
): Promise<string | undefined> {
  const account = await requireDataforseoAccountFor(organizationId);
  return account.kind === "workspace"
    ? `workspace:${account.keyId}`
    : undefined;
}

/** The account a Workflow posts with, to keep in its state. */
export async function pinDataforseoAccount(
  organizationId: string,
): Promise<DataforseoAccountRef> {
  const account = await requireDataforseoAccountFor(organizationId);
  return account.kind === "workspace"
    ? { kind: "workspace", keyId: account.keyId }
    : { kind: "platform" };
}
