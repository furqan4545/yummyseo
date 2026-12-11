import { constantTimeEqual } from "better-auth/crypto";

// While Stripe rotates the secret the header carries one v1 per secret, so any
// match is accepted. The five-minute window is Stripe's own replay tolerance.
const TOLERANCE_SECONDS = 5 * 60;

/**
 * Checks a `Stripe-Signature: t=<unix seconds>,v1=<hex>` header: HMAC-SHA256
 * of "<t>.<raw body>" with the endpoint's signing secret, the scheme Stripe
 * signs webhooks with. The body must be the exact bytes Stripe sent.
 */
export async function verifyStripeSignature(args: {
  header: string | null;
  body: Uint8Array<ArrayBuffer>;
  secret: string;
}) {
  const parts = (args.header ?? "").split(",").map((part) => part.split("="));
  const timestamp = parts.find(([key]) => key === "t")?.[1];
  if (!timestamp || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > TOLERANCE_SECONDS) {
    return false;
  }

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(args.secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const prefix = encoder.encode(`${timestamp}.`);
  const signed = new Uint8Array(prefix.length + args.body.length);
  signed.set(prefix);
  signed.set(args.body, prefix.length);
  const expected = Array.from(
    new Uint8Array(await crypto.subtle.sign("HMAC", key, signed)),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");

  return parts.some(
    ([name, value]) =>
      name === "v1" && !!value && constantTimeEqual(expected, value),
  );
}
