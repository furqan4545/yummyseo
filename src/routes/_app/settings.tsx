import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import {
  isEveryAppClientAuthMode,
  usesBetterAuthClient,
} from "@/lib/auth-mode";
import { pageHead } from "@/client/lib/pageHead";
import {
  GuestSignInNote,
  useIsGuestSession,
} from "@/client/features/auth/GuestSignIn";
import {
  NavSeg,
  navLinkActive,
  WorkspacePage,
} from "@/client/features/settings/optic/layout";

export const Route = createFileRoute("/_app/settings")({
  head: () => pageHead("Settings"),
  component: SettingsLayout,
});

// Account-level settings, tabbed like project settings. Personal = the
// signed-in user (theme, API keys, analytics); Organization = the active org
// (team); SEO data = where the workspace's DataForSEO data comes from. Billing
// keeps its own page — it's linked from paywalls all over.
function SettingsLayout() {
  // Access / no-auth self-host has no memberships — the organization tab
  // would 404.
  const hasOrganization = usesBetterAuthClient();
  // Behind Every App the gateway holds the DataForSEO key.
  const hasSeoData = !isEveryAppClientAuthMode();
  // A guest (a free audit from the home page) has no account settings yet.
  const isGuest = useIsGuestSession();

  return (
    <WorkspacePage
      title="Settings"
      nav={
        !isGuest && (hasOrganization || hasSeoData) ? (
          <NavSeg label="Settings sections">
            <Link
              to="/settings"
              activeOptions={{ exact: true }}
              activeProps={navLinkActive}
            >
              Personal
            </Link>
            {hasOrganization ? (
              <Link to="/settings/organization" activeProps={navLinkActive}>
                Organization
              </Link>
            ) : null}
            {hasSeoData ? (
              <Link to="/settings/data" activeProps={navLinkActive}>
                SEO data
              </Link>
            ) : null}
          </NavSeg>
        ) : null
      }
    >
      {isGuest ? (
        <GuestSignInNote>
          Sign in to change settings, invite your team or connect your own keys.
          Your projects and audits come with you.
        </GuestSignInNote>
      ) : (
        <Outlet />
      )}
    </WorkspacePage>
  );
}
