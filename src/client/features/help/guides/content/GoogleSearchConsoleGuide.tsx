import {
  type GuideProps,
  GuidePart,
  GuideStep,
  GuideTroubles,
  ProjectPageLink,
  StepLink,
} from "@/client/features/help/guides/GuideParts";
import {
  AskAdminStep,
  GoogleClientPart,
} from "@/client/features/help/guides/content/GoogleClientPart";
import { SHOTS } from "@/client/features/help/guides/shots";
import { isHostedClientAuthMode } from "@/lib/auth-mode";

const SEARCH_CONSOLE_URL = "https://search.google.com/search-console";

export function GoogleSearchConsoleGuide({ status }: GuideProps) {
  const hosted = isHostedClientAuthMode();
  return (
    <>
      <GoogleClientPart status={status} product="gsc" />
      <GuidePart
        title="Connect your Google account"
        description="Once per project, by an organization owner or admin. Teammates see the project's data without connecting their own Google account."
        done={status.canManageIntegrations && status.searchConsoleConnected}
        doneLabel="Your Google account is connected to Search Console."
      >
        {status.canManageIntegrations ? (
          <>
            <GuideStep
              title="Open the project's Integrations and click Connect"
              shot={SHOTS.appGscConnect}
            >
              <p>
                Open your project's settings (the gear beside its name), then
                Integrations. On the Google Search Console card, click Connect.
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
            <GuideStep title="Sign in with the Google account that has your site">
              <p>
                Choose the account that sees your site in Search Console, then
                allow YummySEO to view your Search Console data. It only reads;
                it can't change anything in Search Console.
              </p>
            </GuideStep>
            <GuideStep title="Pick your website and click Save property">
              <p>
                Back in YummySEO, choose the Search Console property for this
                project. Clicks, impressions and positions show up in GSC
                Insights.
              </p>
            </GuideStep>
          </>
        ) : (
          <AskAdminStep />
        )}
      </GuidePart>
      <GuideTroubles
        items={[
          ...(hosted
            ? [
                {
                  problem: "Google says access_denied",
                  fix: "You declined access on Google's screen. Click Connect again and allow it.",
                },
              ]
            : [
                {
                  problem: "Google says redirect_uri_mismatch",
                  fix: "The redirect URI in your Google client has to equal the one in this guide exactly: http or https, the host, the port, and no slash at the end. Fix it in Google Cloud under Clients, then try again in a few minutes: Google can take from 5 minutes to a few hours to apply a change.",
                },
                {
                  problem: "Google says access_denied, or the app is blocked",
                  fix: "The app is in Testing and your Google account isn't a test user. Add it under Audience → Test users, or publish the app.",
                },
                {
                  problem: "Search Console disconnects every week",
                  fix: "The app is still in Testing, where Google ends connections after 7 days. Click Publish app under Audience, then connect once more.",
                },
                {
                  problem: "Search Console API isn't enabled",
                  fix: "Turn on the Google Search Console API in the same Google Cloud project as your client, wait a few minutes, then try again.",
                },
              ]),
          {
            problem: "Connected, but there's no website to pick",
            fix: (
              <>
                That Google account has no verified site in Search Console. Add
                and verify your site there, or ask whoever manages it to give
                the account access, then click Refresh.
                <StepLink
                  url={SEARCH_CONSOLE_URL}
                  label="Open Search Console"
                />
              </>
            ),
          },
        ]}
      />
    </>
  );
}
