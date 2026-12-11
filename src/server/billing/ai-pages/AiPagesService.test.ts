import { createHmac } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { AiPagesService } from "./AiPagesService";
import { handleStripeWebhookRequest } from "./stripe-webhook";

// Real SQLite with every migration: the ledger's guarantees live in its SQL.
const { testDb } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return { testDb: await createAiVisibilityTestDb() };
});
const SECRET = "whsec_test";
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({ db: testDb.db }));
vi.mock("@/db/runBatch", () => ({ runBatch: testDb.runBatch }));
vi.mock("@/server/lib/posthog", () => ({ captureServerError: vi.fn() }));
vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: async (name: string) =>
    name === "STRIPE_WEBHOOK_SECRET" ? SECRET : undefined,
  isHostedServerAuthMode: async () => true,
}));

const organizationId = "organization";
const paidCheckout = JSON.stringify({
  type: "checkout.session.completed",
  data: {
    object: {
      id: "cs_test_1",
      mode: "payment",
      payment_status: "paid",
      amount_total: 100,
      currency: "usd",
      metadata: { organization_id: organizationId, pack_id: "pages_300" },
    },
  },
});

/** Delivers `body` as Stripe would, signed with `secret`. */
function deliver(body: string, secret = SECRET) {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");
  return handleStripeWebhookRequest(
    new Request("https://yummyseo.test/api/stripe/webhook", {
      method: "POST",
      headers: { "stripe-signature": `t=${timestamp},v1=${signature}` },
      body,
    }),
  );
}

beforeEach(async () => {
  await testDb.seedProject();
  await testDb.client.executeMultiple(`
    DELETE FROM ai_page_balances;
    DELETE FROM ai_page_purchases;
    DELETE FROM ai_page_reservations;
  `);
});

it("adds a paid checkout's pages once, however often Stripe delivers it", async () => {
  expect((await deliver(paidCheckout)).status).toBe(200);
  expect((await deliver(paidCheckout)).status).toBe(200);

  const account = await AiPagesService.getAccount(organizationId);
  expect(account.balance).toBe(300);
  expect(account.purchases).toHaveLength(1);
});

it("refuses a delivery its signature doesn't match, adding nothing", async () => {
  const response = await deliver(paidCheckout, "whsec_someone_else");

  expect(response.status).toBe(400);
  expect((await AiPagesService.getAccount(organizationId)).balance).toBe(0);
});

it("lets only one of two runs spend the same pages", async () => {
  await deliver(paidCheckout);
  const run = () =>
    AiPagesService.reserve({
      organizationId,
      kind: "summary",
      auditId: "audit",
      pages: 200,
    });

  const results = await Promise.allSettled([run(), run()]);

  const refused = results.filter((result) => result.status === "rejected");
  expect(refused).toHaveLength(1);
  expect(refused[0]).toMatchObject({
    reason: { code: "INSUFFICIENT_CREDITS" },
  });
  expect((await AiPagesService.getAccount(organizationId)).balance).toBe(100);
});
