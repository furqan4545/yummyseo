import { z } from "zod";
import { AiPagesService } from "@/server/billing/ai-pages/AiPagesService";
import { captureServerError } from "@/server/lib/posthog";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { verifyStripeSignature } from "@/server/lib/stripe-signature";

/**
 * Stripe's webhook for AI page purchases, hosted only. Register this URL in
 * the Stripe dashboard for checkout.session.completed and
 * checkout.session.async_payment_succeeded; its signing secret is
 * STRIPE_WEBHOOK_SECRET. Off (404) until that secret is set.
 */
export const STRIPE_WEBHOOK_PATH = "/api/stripe/webhook";

// A delayed payment method completes the session unpaid and pays later.
const PAID_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
]);

const eventSchema = z.object({
  type: z.string(),
  data: z.object({ object: z.record(z.string(), z.unknown()) }),
});

const checkoutSessionSchema = z.object({
  id: z.string().min(1),
  mode: z.string(),
  payment_status: z.string(),
  amount_total: z.number().int().nullable(),
  currency: z.string().nullable(),
  metadata: z.record(z.string(), z.string()).nullable(),
});

export async function handleStripeWebhookRequest(request: Request) {
  if (request.method !== "POST") {
    return new Response("Method not allowed", {
      headers: { Allow: "POST" },
      status: 405,
    });
  }
  const secret = await getOptionalEnvValue("STRIPE_WEBHOOK_SECRET");
  if (!secret) return new Response("Not found", { status: 404 });

  // The signature covers the body's exact bytes.
  const body = new Uint8Array(await request.arrayBuffer());
  const signed = await verifyStripeSignature({
    header: request.headers.get("stripe-signature"),
    body,
    secret,
  });
  if (!signed) {
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }

  let event: z.infer<typeof eventSchema>;
  try {
    event = eventSchema.parse(JSON.parse(new TextDecoder().decode(body)));
  } catch {
    return Response.json({ error: "Invalid payload" }, { status: 400 });
  }
  if (!PAID_EVENTS.has(event.type)) return Response.json({ received: true });

  const parsed = checkoutSessionSchema.safeParse(event.data.object);
  const session = parsed.success ? parsed.data : null;
  const organizationId = session?.metadata?.organization_id;
  const packId = session?.metadata?.pack_id;
  // Not a pack sale (another product on this Stripe account), or not paid
  // yet: nothing to add.
  if (
    !session ||
    session.mode !== "payment" ||
    session.payment_status !== "paid" ||
    !organizationId ||
    !packId
  ) {
    return Response.json({ received: true });
  }

  try {
    const added = await AiPagesService.recordPaidCheckout({
      id: session.id,
      organizationId,
      packId,
      amountCents: session.amount_total ?? 0,
      currency: session.currency ?? "usd",
    });
    if (!added) {
      console.warn("stripe_webhook:not_added", {
        sessionId: session.id,
        packId,
      });
    }
  } catch (error) {
    // A non-2xx makes Stripe deliver it again, and the purchase is added
    // once whichever delivery lands.
    console.error("stripe_webhook:failed", { sessionId: session.id, error });
    await captureServerError(
      error,
      { source: "stripe_webhook", checkout_session_id: session.id },
      organizationId,
    );
    return Response.json(
      { error: "Webhook processing failed" },
      { status: 500 },
    );
  }
  return Response.json({ received: true });
}
