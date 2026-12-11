import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { AppError } from "@/server/lib/errors";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { MIN_BETTER_AUTH_SECRET_LENGTH } from "@/shared/selfhost-checks";

// Workspace DataForSEO keys are encrypted with their own secret, not
// BETTER_AUTH_SECRET: the audit worker runs Lighthouse on a workspace's key
// and must not hold the auth secret (CrawlerCredentialService.ts has the same
// split for crawler signatures).
async function readSecret(): Promise<string | null> {
  const secret = (await getOptionalEnvValue("DATAFORSEO_KEYS_SECRET"))?.trim();
  return secret && secret.length >= MIN_BETTER_AUTH_SECRET_LENGTH
    ? secret
    : null;
}

/** Whether workspace keys can be stored here: DATAFORSEO_KEYS_SECRET is set. */
export async function canStoreWorkspaceKeys(): Promise<boolean> {
  return (await readSecret()) !== null;
}

export async function sealWorkspaceKey(key: string): Promise<string> {
  const secret = await readSecret();
  if (!secret) {
    throw new AppError(
      "AUTH_CONFIG_MISSING",
      `Set DATAFORSEO_KEYS_SECRET to at least ${MIN_BETTER_AUTH_SECRET_LENGTH} random characters to store workspace DataForSEO keys. It encrypts them.`,
    );
  }
  return symmetricEncrypt({ key: secret, data: key });
}

/**
 * The key in memory only, or null when this server can no longer read it
 * (the secret is missing or was changed). Callers fail the call then: they
 * must never fall back to another account.
 */
export async function openWorkspaceKey(sealed: string): Promise<string | null> {
  const secret = await readSecret();
  if (!secret) return null;
  try {
    return await symmetricDecrypt({ key: secret, data: sealed });
  } catch {
    return null;
  }
}
