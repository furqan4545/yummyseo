import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { AiPagesService } from "@/server/billing/ai-pages/AiPagesService";
import { getPublicOrigin } from "@/server/mcp/public-origin";
import { requireAuthenticatedContext } from "@/serverFunctions/middleware";
import { findPagePack } from "@/shared/ai-pages";

/** The organization's AI pages and what it bought. Reading never charges. */
export const getAiPagesAccount = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .handler(({ context }) => AiPagesService.getAccount(context.organizationId));

/**
 * A Stripe Checkout link for one pack, for the browser to open. Stripe sends
 * the buyer back to `returnTo` either way; the pages land when Stripe's
 * webhook confirms the payment.
 */
export const createAiPagesCheckout = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(
    z.object({
      packId: z.string().refine((id) => findPagePack(id) !== undefined, {
        message: "Unknown page pack.",
      }),
      returnTo: z.string().max(2000),
    }),
  )
  .handler(({ data, context }) =>
    AiPagesService.createCheckout(context, {
      ...data,
      origin: getPublicOrigin(getRequest()),
    }),
  );
