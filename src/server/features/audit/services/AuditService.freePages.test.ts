import { beforeEach, describe, expect, it, vi } from "vitest";
import { crawlQuotaMonthStart } from "@/shared/audit-limits";

// No workspace has its own DataForSEO key: calls use the deployment's.
vi.mock("@/server/lib/dataforseo/account", async () =>
  (
    await import("@/server/lib/dataforseo/account-test-support")
  ).deploymentDataforseoAccount(),
);

const { testDb, workflow, engine } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return {
    testDb: await createAiVisibilityTestDb(),
    workflow: {
      create:
        vi.fn<
          (options: {
            params: { config: { maxPages: number } };
          }) => Promise<void>
        >(),
      get: vi.fn(),
    },
    engine: { listUncrawledUrls: vi.fn() },
  };
});

vi.mock("cloudflare:workers", () => ({
  env: {
    DATABASE_PROVIDER: "d1",
    SITE_AUDIT_WORKFLOW: workflow,
    AUDIT_ENGINE: engine,
  },
}));
// With the schema, for the repositories' relational queries (db.query).
vi.mock("@/db", async () => {
  const { drizzle } = await import("drizzle-orm/libsql");
  const schema = await import("@/db/schema");
  return { db: drizzle(testDb.client, { schema }) };
});
vi.mock("@/server/lib/audit/url-policy", () => ({
  normalizeAndValidateStartUrl: async (url: string) => url,
}));
vi.mock("@/server/features/audit/services/CrawlerCredentialService", () => ({
  CrawlerCredentialService: { resolveCrawlerAccess: async () => null },
}));
vi.mock("@/server/email/onboarding-drip", () => ({
  markOnboardingMilestone: vi.fn(),
}));
vi.mock("@/server/billing/subscription", () => ({}));
vi.mock("@/server/features/audit/AuditScratchpad", () => ({}));
vi.mock("@/server/lib/audit/progress-kv", () => ({ AuditProgressKV: {} }));

import { AuditService } from "@/server/features/audit/services/AuditService";

const customer = {
  userId: "user",
  userEmail: "user@example.com",
  organizationId: "organization",
};

/** D1's own timestamp format, which started_at is stored in. */
const d1Time = (date: Date) =>
  date.toISOString().slice(0, 19).replace("T", " ");

function seedAudit(input: {
  id?: string;
  pagesCrawled: number;
  startedAt?: Date;
  status?: string;
}) {
  return testDb.client.execute({
    sql: `INSERT INTO audits (id, project_id, started_by_user_id, start_url, status, pages_crawled, started_at, config)
          VALUES (?, 'project', 'user', 'https://yummyseo.com/', ?, ?, ?, ?)`,
    args: [
      input.id ?? crypto.randomUUID(),
      input.status ?? "completed",
      input.pagesCrawled,
      d1Time(input.startedAt ?? new Date()),
      JSON.stringify({ maxPages: 100, lighthouseStrategy: "none" }),
    ],
  });
}

beforeEach(async () => {
  await testDb.seedProject();
  workflow.get.mockRejectedValue(new Error("not found"));
});

describe("the monthly free page quota", () => {
  const start = (maxPages: number) =>
    AuditService.startAudit({
      actorUserId: "user",
      billingCustomer: customer,
      projectId: "project",
      startUrl: "https://yummyseo.com/",
      maxPages,
      limitTier: "guest",
    });

  it("cuts an audit's page limit to the pages left this month", async () => {
    await seedAudit({ pagesCrawled: 250 });
    await expect(start(100)).resolves.toMatchObject({ maxPages: 50 });
    expect(workflow.create.mock.calls[0][0].params.config.maxPages).toBe(50);
  });

  it("refuses to start once the month's pages are used", async () => {
    await seedAudit({ pagesCrawled: 300 });
    await expect(start(100)).rejects.toMatchObject({
      code: "CRAWL_QUOTA_EXCEEDED",
    });
    expect(workflow.create).not.toHaveBeenCalled();
  });

  it("starts afresh at the month boundary (UTC)", async () => {
    await seedAudit({
      pagesCrawled: 300,
      startedAt: new Date(crawlQuotaMonthStart(new Date()).getTime() - 1_000),
    });
    await expect(start(100)).resolves.toMatchObject({ maxPages: 100 });
  });
});

describe("retrying failed pages", () => {
  it("starts one run, and refuses another while it runs", async () => {
    await seedAudit({ id: "audit", pagesCrawled: 2 });
    await testDb.client.execute(
      `INSERT INTO audit_pages (id, audit_id, url, fetch_class)
       VALUES ('page', 'audit', 'https://yummyseo.com/page', 'error')`,
    );
    engine.listUncrawledUrls.mockResolvedValue({
      attempted: 2,
      pending: 0,
      seen: 2,
      urls: [],
    });
    const retry = () =>
      AuditService.retryFailedPages({
        billingCustomer: customer,
        projectId: "project",
        auditId: "audit",
        limitTier: "guest",
      });
    await expect(retry()).resolves.toMatchObject({ pages: 1 });
    await expect(retry()).rejects.toMatchObject({ code: "CONFLICT" });
    expect(workflow.create).toHaveBeenCalledTimes(1);
    expect(workflow.create.mock.calls[0][0].params).toMatchObject({
      continued: true,
      retryFailed: true,
    });
  });
});
