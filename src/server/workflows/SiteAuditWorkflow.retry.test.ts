import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkflowStep } from "cloudflare:workers";
import type * as RunBatch from "@/db/runBatch";
import type { RenderUsage } from "@/shared/audit-rendering";

const { testDb, scratchpad } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return {
    testDb: await createAiVisibilityTestDb(),
    scratchpad: {
      requeue: vi.fn<(urls: string[]) => Promise<void>>(),
      resume: vi.fn(),
    },
  };
});

vi.mock("cloudflare:workers", () => ({
  WorkflowEntrypoint: vi.fn(),
  env: { DATABASE_PROVIDER: "d1" },
}));
vi.mock("cloudflare:workflows", () => ({
  NonRetryableError: class extends Error {},
}));
// With the schema, for the repositories' relational queries (db.query).
vi.mock("@/db", async () => {
  const { drizzle } = await import("drizzle-orm/libsql");
  const schema = await import("@/db/schema");
  return {
    db: drizzle(testDb.client, { schema }),
    withPgClient: (fn: () => unknown) => fn(),
  };
});
vi.mock("@/db/runBatch", async (importOriginal) => ({
  ...(await importOriginal<typeof RunBatch>()),
  runBatch: testDb.runBatch,
}));
vi.mock("@/server/features/audit/AuditScratchpad", () => ({
  getAuditScratchpad: () => scratchpad,
}));
vi.mock("@/server/workflows/siteAuditWorkflowPhases", () => ({
  runAuditPhases: async () => "finished",
}));
vi.mock("@/server/lib/audit/rendering-billing", () => ({}));
vi.mock("@/server/features/audit/services/CrawlerCredentialService", () => ({
  CrawlerCredentialService: { openCrawlerAccess: vi.fn() },
}));
vi.mock("@/server/lib/posthog", () => ({}));

import { SiteAuditWorkflow } from "./SiteAuditWorkflow";

const step = {
  do: (_name: string, _config: unknown, fn: () => unknown) => fn(),
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the workflow only reaches step.do
} as unknown as WorkflowStep;

function retry(handOff?: { renderUsage: RenderUsage }) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the mocked base class does not inspect Worker constructor context
  return new SiteAuditWorkflow({} as ExecutionContext, {} as Env).run(
    {
      instanceId: "run",
      timestamp: new Date(),
      payload: {
        auditId: "audit",
        billingCustomer: {
          userId: "user",
          userEmail: "user@example.com",
          organizationId: "organization",
        },
        projectId: "project",
        startUrl: "https://yummyseo.com/",
        config: { maxPages: 100, lighthouseStrategy: "none" },
        continued: true,
        retryFailed: true,
        handOff,
      },
    },
    step,
  );
}

const issuePages = () =>
  testDb.client
    .execute("SELECT page_id FROM audit_issues ORDER BY page_id")
    .then(({ rows }) => rows.map((row) => row.page_id));

describe("retrying an audit's failed pages", () => {
  beforeEach(async () => {
    await testDb.seedProject();
    await testDb.client.executeMultiple(`
      INSERT INTO audits (id, project_id, started_by_user_id, start_url, workflow_instance_id)
        VALUES ('audit', 'project', 'user', 'https://yummyseo.com/', 'run');
      INSERT INTO audit_pages (id, audit_id, url, fetch_class) VALUES
        ('ok', 'audit', 'https://yummyseo.com/ok', 'ok'),
        ('error', 'audit', 'https://yummyseo.com/error', 'error'),
        ('limited', 'audit', 'https://yummyseo.com/limited', 'rate_limited'),
        ('blocked', 'audit', 'https://yummyseo.com/blocked', 'blocked');
      INSERT INTO audit_issues (id, audit_id, page_id, page_url, issue_type) VALUES
        ('a', 'audit', 'ok', 'https://yummyseo.com/ok', 'missing-title'),
        ('b', 'audit', 'limited', 'https://yummyseo.com/limited', 'rate-limited-page'),
        ('c', 'audit', 'blocked', 'https://yummyseo.com/blocked', 'blocked-page');
    `);
    scratchpad.resume.mockResolvedValue({
      attempted: 2,
      pending: 2,
      seen: 4,
      lastChunkNo: 1,
    });
  });

  it("queues only the pages that didn't load and clears their issues", async () => {
    await retry();
    expect(scratchpad.requeue).toHaveBeenCalledTimes(1);
    expect(scratchpad.requeue.mock.calls[0][0]).toHaveLength(2);
    expect(scratchpad.requeue).toHaveBeenCalledWith(
      expect.arrayContaining([
        "https://yummyseo.com/error",
        "https://yummyseo.com/limited",
      ]),
    );
    expect(await issuePages()).toEqual(["blocked", "ok"]);
  });

  it("doesn't queue them again in a run the retry was handed to", async () => {
    await retry({ renderUsage: { cloudflareAttempts: 0, contextCredits: 0 } });
    expect(scratchpad.requeue).not.toHaveBeenCalled();
  });
});
