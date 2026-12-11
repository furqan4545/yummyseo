import { beforeEach, describe, expect, it, vi } from "vitest";
import { AiPagesService } from "@/server/billing/ai-pages/AiPagesService";
import type { AuditAiPageReviewRepository } from "@/server/features/audit/repositories/AuditAiPageReviewRepository";
import { auditAiPageReviewSchema } from "@/shared/audit-ai-page-review";

// The AI pages ledger runs on real SQLite, so the balance is what's checked.
const { testDb } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return { testDb: await createAiVisibilityTestDb() };
});
const mocks = vi.hoisted(() => ({
  generateText: vi.fn(),
  getPages: vi.fn(),
  save: vi.fn<typeof AuditAiPageReviewRepository.save>(),
  listPages: vi.fn(),
  queue: vi.fn(),
  claim: vi.fn(),
  failUnfinished: vi.fn(),
  startWorkflow: vi.fn(),
  publicFetch: vi.fn(),
}));

vi.mock("cloudflare:workers", () => ({
  env: { AUDIT_AI_WORKFLOW: {} },
}));
vi.mock("@/db", () => ({ db: testDb.db }));
vi.mock("@/db/runBatch", () => ({ runBatch: testDb.runBatch }));
vi.mock("@/server/lib/startWorkflow", () => ({
  startWorkflow: mocks.startWorkflow,
}));

vi.mock("ai", () => ({
  generateText: mocks.generateText,
  Output: { object: (value: unknown) => value },
}));
vi.mock("@/server/lib/openrouter", () => ({
  getOpenRouterAccess: () => ({ apiKey: "key" }),
  buildChatAgentModel: () => ({ modelId: "deepseek/test" }),
}));
vi.mock("@/server/lib/chatAgent", () => ({ openRouterCostUsd: () => 0 }));
vi.mock("@/server/lib/public-fetch", () => ({
  publicFetch: mocks.publicFetch,
}));
vi.mock("@/server/lib/audit/web-bot-auth", () => ({
  auditRequestHeaders: async () => ({}),
}));
vi.mock("@/server/lib/runtime-env", () => ({
  getWorkersEnv: async () => ({}),
  getOptionalEnvValue: async () => undefined,
  isHostedServerAuthMode: async () => true,
}));
vi.mock("@/server/features/audit/repositories/AuditRepository", () => ({
  AuditRepository: { getAuditForProject: async () => ({ id: "audit" }) },
}));
vi.mock(
  "@/server/features/audit/repositories/AuditAiPageReviewRepository",
  () => ({
    AuditAiPageReviewRepository: {
      getPages: mocks.getPages,
      save: mocks.save,
      listPages: mocks.listPages,
      queue: mocks.queue,
      claim: mocks.claim,
      failUnfinished: mocks.failUnfinished,
    },
  }),
);

import { guestEmail } from "@/shared/guest-account";
import { AuditAiPageReviewService } from "./AuditAiPageReviewService";

const customer = {
  userId: "user",
  userEmail: "user@example.com",
  organizationId: "organization",
  projectId: "project",
};
const balance = async () =>
  (await AiPagesService.getAccount(customer.organizationId)).balance;
const html = (text: string) =>
  new Response(`<html><body><h1>Pricing</h1><p>${text}</p></body></html>`, {
    headers: { "content-type": "text/html" },
  });

const page = (url: string, status: string | null, changedAt?: string) => ({
  url,
  title: "",
  metaDescription: "",
  status,
  changedAt: changedAt ?? new Date().toISOString(),
  reviewJson: null,
  model: null,
  errorCode: null,
});

beforeEach(async () => {
  await testDb.seedProject();
  await testDb.client.executeMultiple(`
    DELETE FROM ai_page_balances;
    DELETE FROM ai_page_purchases;
    DELETE FROM ai_page_reservations;
  `);
  // A $1 pack: 300 pages.
  await AiPagesService.recordPaidCheckout({
    id: "cs_test",
    organizationId: customer.organizationId,
    packId: "pages_300",
    amountCents: 100,
    currency: "usd",
  });
  mocks.claim.mockImplementation(async (_auditId, urls: string[]) => urls);
  mocks.getPages.mockResolvedValue([
    { url: "https://example.com/a", title: "A", metaDescription: "" },
    { url: "https://example.com/b", title: "B", metaDescription: "" },
  ]);
  mocks.save.mockResolvedValue(undefined);
  mocks.publicFetch.mockImplementation(async (url: string) =>
    url.endsWith("/a")
      ? html("We offer the best service in the world.")
      : new Response("", { status: 404 }),
  );
  mocks.generateText.mockResolvedValue({
    output: {
      pages: [
        {
          id: "1",
          findings: [
            {
              tone: "yellow",
              area: "content",
              quote: "the best service in the world",
              problem: "Claim without proof",
              fix: "Name a result a customer got.",
            },
            {
              tone: "red",
              area: "content",
              quote: "words that are not on the page",
              problem: "Made-up quote",
              fix: "Nothing.",
            },
          ],
          newTitle: "",
          newDescription: "",
        },
      ],
    },
    response: { modelId: "deepseek/test" },
  });
});

describe("whole-site page review", () => {
  it("charges only pages it could read and keeps only quotes on the page", async () => {
    const pages = await AuditAiPageReviewService.preparePages(
      {
        auditId: "audit",
        urls: ["https://example.com/a", "https://example.com/b"],
      },
      customer,
    );
    await AuditAiPageReviewService.reviewPages(
      { auditId: "audit", pages },
      customer,
    );

    // One readable page, at one AI page each.
    expect(await balance()).toBe(299);
    const saved = mocks.save.mock.calls[0]?.[1] ?? [];
    const a = saved.find((row) => row.pageUrl.endsWith("/a"));
    expect(a?.status).toBe("ready");
    const review = auditAiPageReviewSchema.parse(
      JSON.parse(a?.reviewJson ?? "{}"),
    );
    expect(review.findings.map((finding) => finding.quote)).toEqual([
      "the best service in the world",
      undefined,
    ]);
    expect(saved.find((row) => row.pageUrl.endsWith("/b"))).toMatchObject({
      status: "failed",
      errorCode: "UPSTREAM_UNAVAILABLE",
    });
  });

  it("refuses to start when the pages can't cover every page it would check", async () => {
    await testDb.client.execute("UPDATE ai_page_balances SET pages = 1");
    mocks.listPages.mockResolvedValue([
      page("https://example.com/a", null),
      page("https://example.com/b", null),
    ]);

    await expect(
      AuditAiPageReviewService.start({ auditId: "audit" }, customer),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_CREDITS" });
    expect(mocks.queue).not.toHaveBeenCalled();
    expect(mocks.startWorkflow).not.toHaveBeenCalled();
  });

  it("starts one background run for the pages not reviewed yet", async () => {
    mocks.listPages.mockResolvedValue([
      page("https://example.com/a", "ready"),
      page("https://example.com/b", "failed"),
      page("https://example.com/c", null),
    ]);
    await AuditAiPageReviewService.start({ auditId: "audit" }, customer);

    expect(mocks.queue).toHaveBeenCalledWith(
      "audit",
      ["https://example.com/b", "https://example.com/c"],
      expect.any(String),
    );
    expect(mocks.startWorkflow).toHaveBeenCalledTimes(1);

    // While those pages are queued, a second start does nothing.
    mocks.listPages.mockResolvedValue([
      page("https://example.com/a", "ready"),
      page("https://example.com/b", "queued"),
    ]);
    await AuditAiPageReviewService.start({ auditId: "audit" }, customer);
    expect(mocks.startWorkflow).toHaveBeenCalledTimes(1);
  });

  it("asks a guest to sign in before checking any page", async () => {
    mocks.listPages.mockResolvedValue([page("https://example.com/a", null)]);

    await expect(
      AuditAiPageReviewService.start(
        { auditId: "audit" },
        { ...customer, userEmail: guestEmail("guest") },
      ),
    ).rejects.toMatchObject({ code: "SIGN_IN_REQUIRED" });
    expect(mocks.queue).not.toHaveBeenCalled();
    expect(mocks.startWorkflow).not.toHaveBeenCalled();
  });

  it("shows a run whose pages stopped changing as failed, so it can run again", async () => {
    const elevenMinutesAgo = new Date(Date.now() - 11 * 60_000).toISOString();
    mocks.listPages.mockResolvedValue([
      page("https://example.com/a", "running", elevenMinutesAgo),
    ]);

    const [row] = await AuditAiPageReviewService.list("audit", "project");

    expect(row).toMatchObject({
      status: "failed",
      errorCode: "UPSTREAM_UNAVAILABLE",
    });
  });
});
