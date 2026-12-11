import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { env, saved } = vi.hoisted(() => ({
  env: new Map<string, string>(),
  saved: new Map<
    string,
    { id: string; login: string; encryptedKey: string; createdAt: string }
  >(),
}));

vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: async (name: string) => env.get(name),
  getRequiredEnvValue: async (name: string) => env.get(name) ?? "",
  isEveryAppServerAuthMode: async () => false,
  isHostedServerAuthMode: async () => false,
}));

// An in-memory table keyed by organization, as the real one is.
vi.mock(
  "@/server/features/dataforseo-keys/repositories/WorkspaceDataforseoKeyRepository",
  () => ({
    WorkspaceDataforseoKeyRepository: {
      findForOrganization: async (organizationId: string) =>
        saved.get(organizationId) ?? null,
      upsert: async (row: {
        id: string;
        organizationId: string;
        login: string;
        encryptedKey: string;
      }) => {
        saved.set(row.organizationId, {
          ...row,
          createdAt: "2026-12-10T00:00:00.000Z",
        });
      },
    },
  }),
);

import { WorkspaceDataforseoKeyService } from "@/server/features/dataforseo-keys/services/WorkspaceDataforseoKeyService";
import { openWorkspaceKey } from "@/server/features/dataforseo-keys/workspaceKeySecret";

const input = {
  organizationId: "org_1",
  userId: "user_1",
  login: "owner@example.com",
  password: "api-password-123",
};

beforeEach(() => {
  env.clear();
  saved.clear();
  env.set("DATAFORSEO_KEYS_SECRET", "s".repeat(40));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function dataforseoAnswers(response: Response) {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("saving a workspace's DataForSEO key", () => {
  it("checks the login with DataForSEO, stores it encrypted, and never returns it", async () => {
    const fetchMock = dataforseoAnswers(
      Response.json({
        status_code: 20000,
        tasks: [{ status_code: 20000, result: [{ login: input.login }] }],
      }),
    );

    const result = await WorkspaceDataforseoKeyService.saveKey(input);

    const key = btoa(`${input.login}:${input.password}`);
    expect(
      new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get("Authorization"),
    ).toBe(`Basic ${key}`);
    const row = saved.get("org_1");
    expect(row?.encryptedKey).not.toContain(input.password);
    await expect(openWorkspaceKey(row?.encryptedKey ?? "")).resolves.toBe(key);
    expect(result).toMatchObject({
      ok: true,
      status: {
        source: "workspace",
        key: { login: input.login, savedAt: "2026-12-10T00:00:00.000Z" },
      },
    });
    expect(JSON.stringify(result)).not.toContain(input.password);
    expect(JSON.stringify(result)).not.toContain(key);
  });

  it("stores nothing when DataForSEO rejects the login", async () => {
    dataforseoAnswers(Response.json({ status_code: 40100 }, { status: 401 }));

    await expect(WorkspaceDataforseoKeyService.saveKey(input)).resolves.toEqual(
      {
        ok: false,
        problem: "rejected",
      },
    );
    expect(saved.size).toBe(0);
  });
});
