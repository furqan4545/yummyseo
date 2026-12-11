import { useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useSession } from "@/lib/auth-client";
import { isGuestEmail } from "@/shared/guest-account";
import {
  isEmailVerificationBypassed,
  isHostedClientAuthMode,
  usesBetterAuthClient,
} from "@/lib/auth-mode";
import {
  getCurrentAuthRedirectFromHref,
  getSignInSearch,
  getVerifyEmailSearch,
} from "@/lib/auth-redirect";

export function useHostedAuthRouteGuard() {
  const navigate = useNavigate();
  const { data: session, isPending } = useSession();
  // The session guard runs wherever Better Auth accounts exist (hosted and the
  // standalone Docker edition); isHostedMode is kept for callers that gate
  // hosted-only surfaces such as billing.
  const isHostedMode = isHostedClientAuthMode();
  const hasAccounts = usesBetterAuthClient();
  // A guest's placeholder email is never verified; there is nothing to verify.
  const emailVerified =
    session?.user?.emailVerified === true ||
    isEmailVerificationBypassed() ||
    isGuestEmail(session?.user?.email);
  // Hosted, the home page is open to visitors: it offers a free site audit
  // (FreeAuditPage) instead of sending them to sign in.
  const onHome =
    useLocation({ select: (location) => location.pathname }) === "/";
  // A returning guest sees it too, with a way back to their audits.
  const showsFreeAudit =
    isHostedMode &&
    onHome &&
    !isPending &&
    (!session?.user?.id || isGuestEmail(session.user.email));

  useEffect(() => {
    if (isPending || !hasAccounts || showsFreeAudit) {
      return;
    }

    const redirectTo = getCurrentAuthRedirectFromHref(window.location.href);

    if (!session?.user?.id) {
      // Hosted, a signed-out visitor goes to the home page (the free audit
      // and Google sign-in). Approving an agent's connection still goes
      // through sign-in, which comes back to the consent page.
      if (isHostedMode && !redirectTo.startsWith("/oauth-consent")) {
        void navigate({ to: "/", replace: true });
        return;
      }
      void navigate({
        to: "/sign-in",
        search: getSignInSearch(redirectTo),
        replace: true,
      });
      return;
    }

    if (!emailVerified) {
      void navigate({
        to: "/verify-email",
        search: getVerifyEmailSearch(session.user.email, redirectTo),
        replace: true,
      });
    }
  }, [
    isPending,
    isHostedMode,
    hasAccounts,
    showsFreeAudit,
    emailVerified,
    session?.user?.email,
    session?.user?.id,
    navigate,
  ]);

  const hasVerifiedSession =
    !isPending && Boolean(session?.user?.id) && emailVerified;

  return {
    isHostedMode,
    canRenderAuthenticatedContent: !hasAccounts || hasVerifiedSession,
    showsFreeAudit,
    // Hosted, the home page waits for the session before rendering the app:
    // the app's home opens the last project at once, which would carry a
    // returning guest past their home page before the check could show it.
    homeWaitsForSession: isHostedMode && onHome && isPending,
  };
}
