import { env } from "cloudflare:workers";
import { z } from "zod";
import { getAuth, hasBetterAuthConfig } from "@/lib/auth";
import { isHostedAuthMode } from "@/lib/auth-mode";
import {
  checkWebGuestEligibility,
  createGuestAccount,
  verifyGuestTurnstile,
} from "@/server/auth/guest-accounts";
import { guestClaimCookie } from "@/server/auth/guest-cookies";
import { AuthRepository } from "@/server/auth/repositories/AuthRepository";
import { TermsAcceptanceService } from "@/server/auth/terms-acceptance";
import { ActivationRepository } from "@/server/features/activation/repositories/ActivationRepository";
import { AuditService } from "@/server/features/audit/services/AuditService";
import { ProjectService } from "@/server/features/projects/services/ProjectService";
import { normalizeAndValidateStartUrl } from "@/server/lib/audit/url-policy";
import { asAppError, describeError } from "@/server/lib/errors";
import { getPublicOrigin } from "@/server/mcp/public-origin";
import { GUEST_MAX_AUDIT_PAGES } from "@/shared/audit-limits";

const bodySchema = z.object({
  url: z.string().trim().min(1).max(2048),
  turnstileToken: z.string().max(4096).optional(),
});

type Guest = { userId: string; userEmail: string; organizationId: string };

/**
 * The home page's free site audit, for a visitor who isn't signed in. Makes a
 * guest account (the kind an agent gets over MCP, guest-accounts.ts), starts
 * an audit of their site in a new project, signs this browser in as the guest
 * and answers with the audit's page. The claim cookie hands the guest's
 * workspace to whichever account signs in here next, so the audit comes along.
 * A visitor the guest rules turn away is sent to sign up instead, without
 * saying which rule, which would only help a script.
 */
export async function handleWebGuestAuditRequest(request: Request) {
  if (!isHostedAuthMode(env.AUTH_MODE) || !hasBetterAuthConfig()) {
    return new Response("Not found", { status: 404 });
  }
  // A cross-site form must not make guests or sign a browser in.
  if (request.headers.get("Origin") !== getPublicOrigin(request)) {
    return Response.json({ error: "FORBIDDEN" }, { status: 403 });
  }
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return Response.json({ error: "VALIDATION_ERROR" }, { status: 400 });
  }
  const auth = getAuth();
  // Signed in after all (another tab): the app opens as usual.
  if (await auth.api.getSession({ headers: request.headers })) {
    return Response.json({ redirectTo: "/" });
  }
  // Checked before anything else, so a typo doesn't use up a guest.
  let startUrl: string;
  try {
    startUrl = await normalizeAndValidateStartUrl(body.data.url);
  } catch (error) {
    const code = asAppError(error)?.code ?? "VALIDATION_ERROR";
    return Response.json({ error: code }, { status: 400 });
  }

  const signUp = { redirectTo: "/sign-up" };
  const eligibility = await checkWebGuestEligibility(request);
  if (!eligibility.eligible) {
    console.log(`web.guest refused: ${eligibility.reason}`);
    return Response.json(
      eligibility.reason === "returning_browser"
        ? { redirectTo: "/sign-in" }
        : signUp,
    );
  }
  if (!(await verifyGuestTurnstile(body.data.turnstileToken, request))) {
    console.log("web.guest refused: turnstile");
    return Response.json(signUp);
  }
  const guest = await createGuestAccount(request, eligibility, (organization) =>
    auth.api.createOrganization({ body: organization }),
  );
  if (!guest) {
    console.log("web.guest refused: ip_limit (concurrent)");
    return Response.json(signUp);
  }

  // The form's clickwrap is the guest's acceptance of the Terms. The guest
  // skips the onboarding wizard, which would edit the project made here.
  await TermsAcceptanceService.acceptCurrentTerms(guest.userId);
  await ActivationRepository.markOnboardingCompleted(
    guest.userId,
    guest.organizationId,
  );
  await AuthRepository.setLastActiveOrganization(
    guest.userId,
    guest.organizationId,
  );
  // The guest exists now, so the browser is signed in whatever happens to
  // the audit; without its project, the app opens on the guest's default one.
  let redirectTo = "/";
  try {
    redirectTo = await startGuestAudit(guest, startUrl);
  } catch (error) {
    console.error(`web.guest audit start failed: ${describeError(error)}`);
  }
  // Sets the session cookies on this response (the tanstackStartCookies
  // plugin), next to the claim cookie below.
  await auth.api.signInGuest({
    body: { userId: guest.userId },
    headers: request.headers,
  });
  return Response.json(
    { redirectTo },
    { headers: { "Set-Cookie": guestClaimCookie(guest.claimToken) } },
  );
}

/** A project for the site, and its audit at the guest's limits. Returns the
 *  audit's page. */
async function startGuestAudit(guest: Guest, startUrl: string) {
  const host = new URL(startUrl).hostname;
  const project = await ProjectService.createProject(guest.organizationId, {
    name: host,
    domain: host,
  });
  const { auditId } = await AuditService.startAudit({
    actorUserId: guest.userId,
    billingCustomer: { ...guest, projectId: project.id },
    projectId: project.id,
    startUrl,
    maxPages: GUEST_MAX_AUDIT_PAGES,
    limitTier: "guest",
  });
  return `/p/${project.id}/audit?${new URLSearchParams({ auditId })}`;
}
