import { SignInIcon } from "@phosphor-icons/react";
import { Link, useLocation } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "cn";
import { Btn, btnClass } from "@/client/components/optic";
import { SidebarMenuItem } from "@/client/components/ui/sidebar";
import {
  AuthPageCard,
  GoogleLogo,
  LastUsedTag,
  TermsAgreementNotice,
} from "@/client/features/auth/AuthPage";
import { useSocialAuth } from "@/client/features/auth/useSocialAuth";
import { Note } from "@/client/features/settings/optic/layout";
import { useSession } from "@/lib/auth-client";
import {
  getCurrentAuthRedirectFromHref,
  getSignInSearch,
} from "@/lib/auth-redirect";
import { isGuestEmail } from "@/shared/guest-account";

/**
 * Whether the browser is signed in as a guest: someone who audited their site
 * from the home page without an account (src/server/auth/web-guest.ts).
 */
export function useIsGuestSession() {
  const { data: session } = useSession();
  return isGuestEmail(session?.user?.email);
}

/**
 * Google sign-in that comes back to this page. Signing in claims the guest's
 * workspace, so the page opens again with its project and audit.
 */
export function useGuestGoogleSignIn() {
  return useSocialAuth("google", {
    redirectTo: getCurrentAuthRedirectFromHref(window.location.href),
  });
}

/** Continue with Google, in Google's own colours. */
export function GuestGoogleButton({
  google,
  children,
  wide = false,
}: {
  google: ReturnType<typeof useGuestGoogleSignIn>;
  children: ReactNode;
  /** The full-width large button of a sign-in card. */
  wide?: boolean;
}) {
  return (
    <Btn
      size={wide ? "lg" : undefined}
      className={wide ? "o-auth-google w-full" : "o-auth-google"}
      icon={<GoogleLogo />}
      pending={google.isStarting}
      onClick={() => void google.start()}
    >
      {google.isStarting ? "Opening Google…" : children}
      <LastUsedTag method="google" />
    </Btn>
  );
}

/**
 * The sidebar's account row for a guest: Sign in, which brings their
 * workspace along and comes back to this page.
 */
export function GuestSidebarSignIn({ onNavigate }: { onNavigate: () => void }) {
  const href = useLocation({ select: (location) => location.href });
  return (
    <SidebarMenuItem className="pt-1">
      <Link
        to="/sign-in"
        search={getSignInSearch(getCurrentAuthRedirectFromHref(href))}
        onClick={onNavigate}
        className={cn(btnClass("primary"), "w-full")}
      >
        <SignInIcon aria-hidden />
        Sign in
      </Link>
    </SidebarMenuItem>
  );
}

/** The plans page for a guest: a plan needs an account. */
export function GuestSignInCard({ title }: { title: string }) {
  const google = useGuestGoogleSignIn();
  return (
    <AuthPageCard
      title={title}
      helperText="Your projects and audits come with you."
      footer={
        <Link
          to="/sign-in"
          search={getSignInSearch(
            getCurrentAuthRedirectFromHref(window.location.href),
          )}
          className="o-auth-link"
        >
          Sign in another way
        </Link>
      }
    >
      <GuestGoogleButton google={google} wide>
        Continue with Google
      </GuestGoogleButton>
      <TermsAgreementNotice action="By continuing with Google" />
      {google.error ? <p className="o-auth-error">{google.error}</p> : null}
    </AuthPageCard>
  );
}

/** What a guest sees on a page only an account can use (billing, settings). */
export function GuestSignInNote({ children }: { children: ReactNode }) {
  const google = useGuestGoogleSignIn();
  return (
    <Note
      action={
        <GuestGoogleButton google={google}>
          Continue with Google
        </GuestGoogleButton>
      }
    >
      <p>{children}</p>
      <TermsAgreementNotice
        action="By continuing with Google"
        className="o-guest-terms"
      />
      {google.error ? (
        <p className="o-bad-text" role="alert">
          {google.error}
        </p>
      ) : null}
    </Note>
  );
}
