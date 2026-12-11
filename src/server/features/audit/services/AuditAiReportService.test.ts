import { beforeEach, describe, expect, it, vi } from "vitest";
import { AiPagesService } from "@/server/billing/ai-pages/AiPagesService";
import type { AuditAiReportRepository } from "@/server/features/audit/repositories/AuditAiReportRepository";
import { auditAiReportSchema } from "@/shared/audit-ai-report";
import { guestEmail } from "@/shared/guest-account";
import type { AiReportJob } from "./AuditAiReportService";

type JobParams = {
  job: AiReportJob;
  customer: typeof customer;
};

// The AI pages ledger runs on real SQLite, so the balance is what's checked.
const { testDb } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return { testDb: await createAiVisibilityTestDb() };
});
const mocks = vi.hoisted(() => ({
  generateText: vi.fn(),
  getReport: vi.fn(),
  claim: vi.fn(),
  saveReport: vi.fn<typeof AuditAiReportRepository.saveReport>(),
  fail: vi.fn(),
  abandon: vi.fn(),
  buildChatAgentModel: vi.fn(),
  startWorkflow:
    vi.fn<
      (workflow: unknown, options: { params: JobParams }) => Promise<void>
    >(),
}));

vi.mock("cloudflare:workers", () => ({ env: { AUDIT_AI_WORKFLOW: {} } }));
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
  buildChatAgentModel: mocks.buildChatAgentModel,
}));
vi.mock("@/server/lib/chatAgent", () => ({ openRouterCostUsd: () => 0 }));
vi.mock("@/server/lib/runtime-env", () => ({
  getWorkersEnv: async () => ({}),
  getOptionalEnvValue: async () => undefined,
  isHostedServerAuthMode: async () => true,
}));
vi.mock("@/server/features/audit/services/AuditResultsService", () => ({
  AuditResultsService: {
    getSummary: async () => ({
      audit: {
        startUrl: "https://example.com/",
        status: "completed",
        completedAt: "2026-12-01T10:00:00.000Z",
      },
      pageCount: 12,
      canonicalHost: "example.com",
      lighthouse: [],
    }),
  },
}));
vi.mock("@/server/features/audit/repositories/auditResultsQueries", () => ({
  listAuditIssues: async () => [],
  listProblemPages: async () => [],
}));
vi.mock("@/server/features/audit/repositories/auditSummaryQueries", () => ({
  getIssueTypePageCountsForAudit: async () => [],
}));
vi.mock("@/server/features/audit/repositories/AuditRepository", () => ({
  AuditRepository: { getAuditForProject: vi.fn() },
}));
vi.mock("@/server/features/audit/repositories/AuditAiReportRepository", () => ({
  AuditAiReportRepository: {
    get: mocks.getReport,
    claim: mocks.claim,
    saveReport: mocks.saveReport,
    fail: mocks.fail,
    abandon: mocks.abandon,
  },
}));

import { AuditAiReportService } from "./AuditAiReportService";

const customer = {
  userId: "user",
  userEmail: "user@example.com",
  organizationId: "organization",
  projectId: "project",
};
const balance = async () =>
  (await AiPagesService.getAccount(customer.organizationId)).balance;
const generate = (regenerate = false) =>
  AuditAiReportService.generate(
    { auditId: "audit", regenerate, model: "thorough" },
    customer,
  );
/** Runs the job step that the last generate started, as the job would. */
const runJob = async () => {
  const params = mocks.startWorkflow.mock.calls.at(-1)?.[1].params;
  if (!params) throw new Error("No job was started.");
  await AuditAiReportService.write(params.job, params.customer);
};

const modelOutput = {
  verdict: "The site is in good shape.",
  fixFirst: [],
  pages: [],
  good: [],
  aiAnswers: ["Keep pages crawlable."],
};
const report = { version: 2, ...modelOutput };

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
  mocks.getReport.mockResolvedValue(null);
  mocks.claim.mockResolvedValue(true);
  mocks.saveReport.mockResolvedValue(true);
  mocks.fail.mockResolvedValue(undefined);
  mocks.abandon.mockResolvedValue(undefined);
  mocks.buildChatAgentModel.mockReturnValue({ modelId: "openai/gpt-test" });
  mocks.generateText.mockResolvedValue({
    output: modelOutput,
    response: { modelId: "openai/gpt-test" },
  });
});

describe("AI report generation", () => {
  it("returns a ready report without charging when not regenerating", async () => {
    mocks.getReport.mockResolvedValue({
      status: "ready",
      reportJson: JSON.stringify(report),
      model: "openai/gpt-test",
      auditCompletedAt: "2026-12-01T10:00:00.000Z",
      createdAt: "2026-12-01T10:05:00.000Z",
      completedAt: "2026-12-01T10:06:00.000Z",
    });

    expect(await generate()).toMatchObject({ status: "ready", stale: false });
    expect(mocks.claim).not.toHaveBeenCalled();
    expect(await balance()).toBe(300);
    expect(mocks.generateText).not.toHaveBeenCalled();
  });

  it("asks a guest to sign in before reserving pages or calling a model", async () => {
    await expect(
      AuditAiReportService.generate(
        { auditId: "audit", regenerate: false, model: "thorough" },
        { ...customer, userEmail: guestEmail("guest") },
      ),
    ).rejects.toMatchObject({ code: "SIGN_IN_REQUIRED" });
    expect(mocks.claim).not.toHaveBeenCalled();
    expect(await balance()).toBe(300);
    expect(mocks.startWorkflow).not.toHaveBeenCalled();
  });

  it("reserves nothing when another click is already generating", async () => {
    mocks.claim.mockResolvedValue(false);
    mocks.getReport.mockResolvedValueOnce(null).mockResolvedValueOnce({
      status: "generating",
      createdAt: new Date().toISOString(),
    });

    expect(await generate()).toMatchObject({ status: "generating" });
    expect(await balance()).toBe(300);
  });

  it("gives the pages back and fails the report when the model fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.generateText.mockRejectedValue(new Error("provider down"));

    expect(await generate()).toMatchObject({ status: "generating" });
    // Sonnet's 175 pages are held while the job runs.
    expect(await balance()).toBe(125);
    await runJob();
    expect(await balance()).toBe(300);
    expect(mocks.saveReport).not.toHaveBeenCalled();
    expect(mocks.fail).toHaveBeenCalledWith(
      expect.objectContaining({ errorCode: "UPSTREAM_UNAVAILABLE" }),
    );
  });

  it("refuses a run the pages can't cover, leaving no failed report", async () => {
    await testDb.client.execute("UPDATE ai_page_balances SET pages = 174");

    await expect(generate()).rejects.toMatchObject({
      code: "INSUFFICIENT_CREDITS",
    });
    expect(mocks.startWorkflow).not.toHaveBeenCalled();
    expect(mocks.abandon).toHaveBeenCalledTimes(1);
    expect(mocks.fail).not.toHaveBeenCalled();
    expect(await balance()).toBe(174);
  });

  it("runs the chosen model in the job and keeps its pages once it's saved", async () => {
    const result = await AuditAiReportService.generate(
      { auditId: "audit", regenerate: false, model: "quick" },
      customer,
    );
    expect(result).toMatchObject({ status: "generating" });
    // Reserved when the person asked; nothing written yet.
    expect(await balance()).toBe(295);
    expect(mocks.generateText).not.toHaveBeenCalled();

    await runJob();
    const saved = auditAiReportSchema.parse(
      JSON.parse(mocks.saveReport.mock.calls[0]?.[0].reportJson ?? "{}"),
    );
    expect(saved.verdict).toBe(report.verdict);
    expect(mocks.buildChatAgentModel).toHaveBeenCalledWith(
      expect.anything(),
      "deepseek/deepseek-v4.1-flash-1017",
      "medium",
    );
    expect(mocks.saveReport).toHaveBeenCalledTimes(1);
    expect(await balance()).toBe(295);
  });

  it("replaces a report stored in an older shape on the next run", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getReport.mockResolvedValue({
      status: "ready",
      reportJson: JSON.stringify({ headline: "Old report" }),
      model: "openai/gpt-test",
      errorCode: null,
      auditCompletedAt: "2026-12-01T10:00:00.000Z",
      createdAt: "2026-12-01T10:05:00.000Z",
      completedAt: "2026-12-01T10:06:00.000Z",
    });

    expect(await generate()).toMatchObject({ status: "generating" });
    expect(mocks.claim).toHaveBeenCalledWith(
      expect.objectContaining({ regenerate: true }),
    );
  });
});
