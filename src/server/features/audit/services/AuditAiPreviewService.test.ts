import { beforeEach, describe, expect, it, vi } from "vitest";
import { sort } from "remeda";
import { auditIssues, auditPages, audits } from "@/db/schema";
import { AiPagesService } from "@/server/billing/ai-pages/AiPagesService";
import { AuditStatus } from "@/shared/audit-status";
import { guestEmail } from "@/shared/guest-account";

// The review rows and the AI pages ledger run on real SQLite, so what was
// queued and what was charged are what's checked.
const { testDb } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return { testDb: await createAiVisibilityTestDb() };
});
const mocks = vi.hoisted(() => ({
  generateText: vi.fn(),
  startWorkflow:
    vi.fn<
      (
        workflow: unknown,
        options: { params: { free?: boolean; urls?: string[] } },
      ) => Promise<void>
    >(),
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
  publicFetch: async () =>
    new Response("<html><body><h1>Shop</h1><p>Fresh bread.</p></body></html>", {
      headers: { "content-type": "text/html" },
    }),
}));
vi.mock("@/server/lib/audit/web-bot-auth", () => ({
  auditRequestHeaders: async () => ({}),
}));
vi.mock("@/server/lib/runtime-env", () => ({
  getWorkersEnv: async () => ({}),
  getOptionalEnvValue: async () => undefined,
  isHostedServerAuthMode: async () => true,
}));
// Read through Drizzle's relational API, which this test database lacks.
vi.mock("@/server/features/audit/repositories/AuditRepository", () => ({
  AuditRepository: {
    getAuditForProject: async () => ({
      id: "audit",
      status: "completed",
      startUrl: "https://example.com",
    }),
  },
}));

import { AuditAiPageReviewService } from "./AuditAiPageReviewService";
import { AuditAiPreviewService } from "./AuditAiPreviewService";

const auditId = "audit";
const member = {
  userId: "user",
  userEmail: "user@example.com",
  organizationId: "organization",
  projectId: "project",
};
const guest = { ...member, userEmail: guestEmail("guest") };
const url = (path: string) => `https://example.com${path}`;
// The start page has no problems; /e has the most.
const ISSUES_BY_PATH = {
  "/": 0,
  "/a": 1,
  "/b": 4,
  "/c": 2,
  "/d": 3,
  "/e": 5,
  "/f": 0,
};
const PREVIEW = ["/", "/e", "/b", "/d", "/c"].map(url);

const balance = async () =>
  (await AiPagesService.getAccount(member.organizationId)).balance;
const workflowUrls = () =>
  mocks.startWorkflow.mock.calls.flatMap(([, options]) =>
    options.params.free ? (options.params.urls ?? []) : [],
  );

/** The free check as its workflow runs it: read, then review for free. */
async function runFreeCheck() {
  await AuditAiPreviewService.start({ auditId }, guest);
  const pages = await AuditAiPageReviewService.preparePages(
    { auditId, urls: workflowUrls() },
    guest,
  );
  await AuditAiPageReviewService.reviewPages(
    { auditId, pages, free: true },
    guest,
  );
}

beforeEach(async () => {
  await testDb.seedProject();
  await testDb.client.executeMultiple(`
    DELETE FROM ai_page_balances;
    DELETE FROM ai_page_purchases;
    DELETE FROM ai_page_reservations;
  `);
  await testDb.db.insert(audits).values({
    id: auditId,
    projectId: "project",
    startedByUserId: "user",
    startUrl: "https://example.com",
    status: AuditStatus.Completed,
  });
  const paths = Object.keys(ISSUES_BY_PATH);
  await testDb.db.insert(auditPages).values(
    paths.map((path) => ({
      id: path,
      auditId,
      url: url(path),
      statusCode: 200,
      wordCount: 120,
      crawlDepth: path === "/" ? 0 : 1,
    })),
  );
  await testDb.db.insert(auditIssues).values(
    Object.entries(ISSUES_BY_PATH).flatMap(([path, issues]) =>
      Array.from({ length: issues }, (_, index) => ({
        id: `${path}-${index}`,
        auditId,
        pageId: path,
        pageUrl: url(path),
        issueType: `issue-${index}`,
      })),
    ),
  );
  // Every page the model is sent comes back with nothing to fix.
  mocks.generateText.mockResolvedValue({
    output: { pages: [] },
    response: { modelId: "deepseek/test" },
  });
});

describe("free AI check", () => {
  it("checks the start page and the pages with the most problems, once per audit", async () => {
    // Two tabs open the finished audit at the same moment, then a reload.
    await Promise.all([
      AuditAiPreviewService.start({ auditId }, guest),
      AuditAiPreviewService.start({ auditId }, guest),
    ]);
    await AuditAiPreviewService.start({ auditId }, guest);
    // A continued crawl adds a page with more problems than any checked one.
    await testDb.db.insert(auditPages).values({
      id: "/g",
      auditId,
      url: url("/g"),
      statusCode: 200,
      wordCount: 120,
    });
    await testDb.db.insert(auditIssues).values(
      Array.from({ length: 9 }, (_, index) => ({
        id: `/g-${index}`,
        auditId,
        pageId: "/g",
        pageUrl: url("/g"),
        issueType: `issue-${index}`,
      })),
    );
    await AuditAiPreviewService.start({ auditId }, guest);

    expect(sort(workflowUrls(), (a, b) => a.localeCompare(b))).toEqual(
      sort(PREVIEW, (a, b) => a.localeCompare(b)),
    );
    const rows = await AuditAiPageReviewService.list(auditId, "project");
    expect(rows.filter((row) => row.status === "queued")).toHaveLength(5);
  });

  it("reviews its pages without reserving or taking any AI pages", async () => {
    // A guest's workspace has no AI pages at all.
    await runFreeCheck();

    const rows = await AuditAiPageReviewService.list(auditId, "project");
    expect(
      sort(
        rows.filter((row) => row.status === "ready").map((row) => row.url),
        (a, b) => a.localeCompare(b),
      ),
    ).toEqual(sort(PREVIEW, (a, b) => a.localeCompare(b)));
    const reservations = await testDb.client.execute(
      "SELECT count(*) AS n FROM ai_page_reservations",
    );
    expect(reservations.rows[0]?.n).toBe(0);
    expect(await balance()).toBe(0);
  });

  it("leaves the pages it checked out of the paid review that follows", async () => {
    await runFreeCheck();
    // Signed in, with a $1 pack: 300 pages.
    await AiPagesService.recordPaidCheckout({
      id: "cs_test",
      organizationId: member.organizationId,
      packId: "pages_300",
      amountCents: 100,
      currency: "usd",
    });

    await AuditAiPageReviewService.start({ auditId }, member);
    const queued = await AuditAiPageReviewService.queuedUrls(auditId);
    expect(queued).toEqual([url("/a"), url("/f")]);
    const pages = await AuditAiPageReviewService.preparePages(
      { auditId, urls: queued },
      member,
    );
    await AuditAiPageReviewService.reviewPages({ auditId, pages }, member);

    expect(await balance()).toBe(298);
  });
});
