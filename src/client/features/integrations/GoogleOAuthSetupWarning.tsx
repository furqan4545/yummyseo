import { Link } from "@tanstack/react-router";
import { WarningIcon, InfoIcon } from "@phosphor-icons/react";
import {
  guideLink,
  type GuideId,
} from "@/client/features/help/guides/guideLinks";
import { isEveryAppClientAuthMode } from "@/lib/auth-mode";

export function GoogleOAuthSetupWarning({
  integrationName,
  guide,
}: {
  integrationName: string;
  /** The setup guide that walks through it, with screenshots. */
  guide: GuideId;
}) {
  if (isEveryAppClientAuthMode()) {
    // Google connects through the gateway, which holds the Google client;
    // YummySEO holds none here (server/features/google/googleAccess.ts).
    return (
      <div className="o-ws-note">
        <InfoIcon aria-hidden />
        <div className="o-ws-note-text">
          <p>
            <b>Add Google to Every App first.</b> An owner or admin does this
            once: create a Google OAuth client with the redirect URI{" "}
            <code>
              https://&lt;your gateway&gt;/connect/google-workspace/callback
            </code>
            , then paste its client ID and secret in Every App under Manage
            workspace → Providers, or run{" "}
            <code>
              pnpm everyapp secret set GOOGLE_WORKSPACE_CLIENT_ID
              GOOGLE_WORKSPACE_CLIENT_SECRET
            </code>
            . Then connect {integrationName} here.
          </p>
          <p>
            <Link {...guideLink(guide)} className="o-ws-link">
              Open the {integrationName} setup guide
            </Link>
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="o-ws-note o-ws-note-warn">
      <WarningIcon aria-hidden />
      <div className="o-ws-note-text">
        <p>
          <b>Google OAuth client not configured.</b> Add your Google client ID
          and secret to this YummySEO deployment before connecting{" "}
          {integrationName}.
        </p>
        <p>
          <Link {...guideLink(guide)} className="o-ws-link">
            Open the {integrationName} setup guide
          </Link>
        </p>
      </div>
    </div>
  );
}
