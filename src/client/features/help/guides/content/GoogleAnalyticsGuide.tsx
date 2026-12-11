import {
  type GuideProps,
  GuidePart,
  GuideStep,
  GuideTroubles,
  ProjectPageLink,
} from "@/client/features/help/guides/GuideParts";
import {
  AskAdminStep,
  GoogleClientPart,
} from "@/client/features/help/guides/content/GoogleClientPart";
import { SHOTS } from "@/client/features/help/guides/shots";
import {
  isEveryAppClientAuthMode,
  isHostedClientAuthMode,
} from "@/lib/auth-mode";

export function GoogleAnalyticsGuide({ status }: GuideProps) {
  const hosted = isHostedClientAuthMode();
  const everyApp = isEveryAppClientAuthMode();
  return (
    <>
      <GoogleClientPart status={status} product="ga4" />
      <GuidePart
        title="Connect your Google account"
        description={
          everyApp
            ? "Once per project, by an organization owner or admin. Behind Every App one Google connection covers Search Console and Google Analytics together."
            : "Once per project, by an organization owner or admin. It's a separate approval from Search Console, even with the same Google account."
        }
        done={status.canManageIntegrations && status.analyticsConnected}
        doneLabel="Your Google account is connected to Google Analytics."
      >
        {status.canManageIntegrations ? (
          <>
            <GuideStep
              title="Open the project's Integrations and click Connect"
              shot={SHOTS.appGa4Connect}
            >
              <p>
                Open your project's settings (the gear beside its name), then
                Integrations. On the Google Analytics card, click Connect.
                {hosted
                  ? null
                  : " Until the parts above are done, the card says Setup required instead."}{" "}
                If the card already shows a property, this project is connected:
                Change property or account picks another.
              </p>
              <ProjectPageLink
                page="/p/$projectId/settings/integrations"
                label="Open Integrations"
              />
            </GuideStep>
            <GuideStep title="Sign in and allow read-only Analytics access">
              <p>
                Choose the Google account that can see your GA4 property, then
                allow YummySEO to view your Analytics data. It only reads; it
                can't change anything in Google Analytics.
              </p>
            </GuideStep>
            <GuideStep title="Pick your GA4 property and click Save property">
              <p>
                Back in YummySEO, choose the property for this project. Organic
                traffic shows on the project dashboard.
              </p>
            </GuideStep>
          </>
        ) : (
          <AskAdminStep />
        )}
      </GuidePart>
      <GuideTroubles
        items={
          hosted
            ? [
                {
                  problem: "Google says access_denied",
                  fix: "You declined access on Google's screen. Click Connect again and allow it.",
                },
                {
                  problem: "No properties to pick",
                  fix: "Check that the Google account you connected can see the property in Google Analytics.",
                },
              ]
            : [
                {
                  problem: "Google says redirect_uri_mismatch",
                  fix: everyApp
                    ? "The redirect URI in the gateway's Google client has to be https://<your gateway>/connect/google-workspace/callback exactly. Fix it in Google Cloud under Clients, then try again in a few minutes: Google can take from 5 minutes to a few hours to apply a change."
                    : "The Google Analytics redirect URI in your Google client has to equal the one in this guide exactly: http or https, the host, the port, and no slash at the end. Keep the Search Console one too if you use both. Then try again in a few minutes: Google can take from 5 minutes to a few hours to apply a change.",
                },
                {
                  problem: "No properties to pick",
                  fix: "Check that the Google Analytics Admin API is on in the same Google Cloud project as your client, and that the Google account you connected can see the property in Google Analytics.",
                },
                {
                  problem:
                    "The dashboard says the Google Analytics Data API isn't enabled",
                  fix: "Turn on the Google Analytics Data API in the same Google Cloud project as your client, wait a few minutes, then reload the dashboard.",
                },
                {
                  problem: "Analytics disconnects every week",
                  fix: "The app is still in Testing, where Google ends connections after 7 days. Click Publish app under Audience, then connect once more.",
                },
              ]
        }
      />
    </>
  );
}
