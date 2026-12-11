import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { env, findForOrganization, findById } = vi.hoisted(() => ({
  env: new Map<string, string>(),
  findForOrganization: vi.fn(),
  findById: vi.fn(),
}));

vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: async (name: string) => env.get(name),
  getRequiredEnvValue: async (name: string) => {
    const value = env.get(name);
    if (!value)
      throw new Error(`Missing required environment variable: ${name}`);
    return value;
  },
  isEveryAppServerAuthMode: async () => false,
  isHostedServerAuthMode: async () => false,
}));

vi.mock(
  "@/server/features/dataforseo-keys/repositories/WorkspaceDataforseoKeyRepository",
  () => ({
    WorkspaceDataforseoKeyRepository: { findForOrganization, findById },
  }),
);

import {
  withDataforseoAccount,
  withDataforseoOrganization,
} from "@/server/lib/dataforseo/account";
import { dataforseoPost } from "@/server/lib/dataforseo/core";
import { sealWorkspaceKey } from "@/server/features/dataforseo-keys/workspaceKeySecret";

const KEYS_SECRET = "k".repeat(40);
const WORKSPACE_KEY = "d29ya3NwYWNlOmtleQ==";
const DEPLOYMENT_KEY = "ZGVwbG95bWVudDprZXk=";

let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

beforeEach(() => {
  env.clear();
  env.set("DATAFORSEO_KEYS_SECRET", KEYS_SECRET);
  env.set("DATAFORSEO_API_KEY", DEPLOYMENT_KEY);
  findForOrganization.mockResolvedValue(null);
  findById.mockResolvedValue(null);
  fetchMock = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => Response.json({ status_code: 20000 }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function savedKey(id = "key_1") {
  return { id, encryptedKey: await sealWorkspaceKey(WORKSPACE_KEY) };
}

function sentAuthorization() {
  return new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get(
    "Authorization",
  );
}

const call = () => dataforseoPost("/v3/backlinks/summary/live", []);

describe("a workspace's DataForSEO account", () => {
  it("sends the workspace's own key, never the deployment's", async () => {
    findForOrganization.mockResolvedValue(await savedKey());

    await withDataforseoOrganization("org_1", call);

    expect(findForOrganization).toHaveBeenCalledWith("org_1");
    expect(sentAuthorization()).toBe(`Basic ${WORKSPACE_KEY}`);
  });

  // Falling back would bill the platform for a workspace that chose to pay
  // DataForSEO itself.
  it("refuses a saved key this server can't read instead of using the deployment's", async () => {
    findForOrganization.mockResolvedValue(await savedKey());
    env.set("DATAFORSEO_KEYS_SECRET", "a-different-secret-".repeat(3));

    await expect(
      withDataforseoOrganization("org_1", call),
    ).rejects.toMatchObject({ code: "DATAFORSEO_KEY_INVALID" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("locks SEO data when neither the workspace nor the deployment has a key", async () => {
    env.delete("DATAFORSEO_API_KEY");

    await expect(
      withDataforseoOrganization("org_1", call),
    ).rejects.toMatchObject({ code: "DATAFORSEO_NOT_CONFIGURED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  // A task belongs to the account that posted it: a run that posted on a key
  // the owner has since replaced can't read its results with the new one.
  it("fails a run pinned to a key that was replaced", async () => {
    findForOrganization.mockResolvedValue(await savedKey("key_2"));

    await expect(
      withDataforseoAccount(
        "org_1",
        { kind: "workspace", keyId: "key_1" },
        call,
      ),
    ).rejects.toMatchObject({ code: "DATAFORSEO_KEY_INVALID" });
    expect(findById).toHaveBeenCalledWith("org_1", "key_1");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
