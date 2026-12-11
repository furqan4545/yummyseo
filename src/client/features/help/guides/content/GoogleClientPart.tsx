import {
  CopyValue,
  GuidePart,
  GuideStep,
  SecretPlaces,
  StepLink,
} from "@/client/features/help/guides/GuideParts";
import { SHOTS } from "@/client/features/help/guides/shots";
import type { GuideShot } from "@/client/features/help/guides/shots";
import {
  isEveryAppClientAuthMode,
  isHostedClientAuthMode,
} from "@/lib/auth-mode";
import type { SetupGuideStatus } from "@/serverFunctions/setupGuides";

const CLOUD = "https://console.cloud.google.com";

/** The Google APIs a product needs turned on in Google Cloud. */
const PRODUCT_APIS = {
  gsc: [
    {
      name: "Google Search Console API",
      url: `${CLOUD}/apis/library/searchconsole.googleapis.com`,
      shot: SHOTS.gscApiEnable,
    },
  ],
  ga4: [
    {
      name: "Google Analytics Admin API",
      url: `${CLOUD}/apis/library/analyticsadmin.googleapis.com`,
      shot: SHOTS.analyticsApiEnable,
    },
    {
      name: "Google Analytics Data API",
      url: `${CLOUD}/apis/library/analyticsdata.googleapis.com`,
      shot: undefined,
    },
  ],
} satisfies Record<
  string,
  { name: string; url: string; shot: GuideShot | undefined }[]
>;

/**
 * The once-per-deployment parts of the Google guides: the product's APIs on
 * in a Google Cloud project, and an OAuth client this YummySEO signs in with.
 * Search Console and Analytics share the client, so its redirect URIs cover
 * both. Nothing reports which APIs are on, so that part never folds: a client
 * made for one product doesn't turn on the other's APIs. On the hosted app the
 * client is ours, so there's nothing to do; behind Every App the gateway holds
 * it instead, and its one client serves both products.
 */
export function GoogleClientPart({
  status,
  product,
}: {
  status: SetupGuideStatus;
  product: keyof typeof PRODUCT_APIS;
}) {
  if (isHostedClientAuthMode()) return null;
  const everyApp = isEveryAppClientAuthMode();
  const origin = window.location.origin;
  const apis = everyApp
    ? [...PRODUCT_APIS.gsc, ...PRODUCT_APIS.ga4]
    : PRODUCT_APIS[product];
  return (
    <>
      <GuidePart
        title={
          everyApp
            ? "Turn on the Google APIs"
            : product === "gsc"
              ? "Turn on the Search Console API"
              : "Turn on the Google Analytics APIs"
        }
        description={
          everyApp
            ? "In the Google Cloud project for Every App's Google client. One client covers Search Console and Google Analytics, so turn on all three."
            : "In the Google Cloud project for this YummySEO's Google client, even if the client already exists. Already on? Google shows Manage instead of Enable."
        }
      >
        {apis.map((api) => (
          <GuideStep
            key={api.name}
            title={`Turn on the ${api.name}`}
            shot={api.shot}
          >
            <p>
              Pick your project at the top of Google Cloud, or create one, then
              click Enable.
            </p>
            <StepLink url={api.url} label={`Open the ${api.name}`} />
          </GuideStep>
        ))}
      </GuidePart>
      <ClientSteps status={status} everyApp={everyApp} origin={origin} />
    </>
  );
}

function ClientSteps({
  status,
  everyApp,
  origin,
}: {
  status: SetupGuideStatus;
  everyApp: boolean;
  origin: string;
}) {
  return (
    <GuidePart
      title={everyApp ? "Add Google to Every App" : "Set up Google sign-in"}
      description={
        everyApp
          ? "Once per workspace, by an owner or admin. About 10 minutes in Google Cloud."
          : "Once per YummySEO, by whoever runs it. About 10 minutes in Google Cloud. Search Console and Google Analytics share it."
      }
      done={status.googleOAuth}
      doneLabel={
        everyApp
          ? "Every App has a Google client for YummySEO."
          : "This YummySEO has a Google client."
      }
    >
      <GuideStep
        title="Name the app people see when they sign in"
        shot={SHOTS.googleBranding}
      >
        <p>
          In Google Auth Platform, open Branding. If it asks you to get started,
          enter an app name such as YummySEO and your email, choose External,
          and finish the steps.
        </p>
        <StepLink url={`${CLOUD}/auth/branding`} label="Open Branding" />
      </GuideStep>
      <GuideStep
        title="Publish the app, or add yourself as a test user"
        shot={SHOTS.googleAudience}
      >
        <p>
          Open Audience and click Publish app, so connections don't expire. You
          don't need Google's verification for your own use. If Publish app is
          greyed out, finish Branding first.
        </p>
        <p>
          Or stay in Testing: under Test users, click Add users and add the
          Google account that has your site. Google ends connections made in
          Testing after 7 days, even if you publish later, so connect again once
          you publish.
        </p>
        <p>
          At sign-in Google warns that it hasn't verified the app. In Testing,
          click Continue. Once published, click Advanced, then Go to your app's
          name.
        </p>
        <StepLink url={`${CLOUD}/auth/audience`} label="Open Audience" />
      </GuideStep>
      <GuideStep
        title="Create an OAuth client for a web application"
        shot={SHOTS.googleClientType}
      >
        <p>
          Open Clients, click Create client, and choose Web application as the
          application type.
        </p>
        <StepLink
          url={`${CLOUD}/auth/clients/create`}
          label="Create a client"
        />
      </GuideStep>
      <GuideStep
        title="Add the redirect URIs, then click Create"
        shot={SHOTS.googleClientForm}
      >
        <p>
          Under Authorized redirect URIs, click Add URI for each address below.
          Each has to match exactly: http or https, the port, and no slash at
          the end.
        </p>
        {everyApp ? (
          <CopyValue
            label="Redirect URI"
            value="https://<your gateway>/connect/google-workspace/callback"
          />
        ) : (
          <>
            <CopyValue
              label="Search Console redirect URI"
              value={`${origin}/api/gsc/oauth/callback`}
            />
            <CopyValue
              label="Google Analytics redirect URI"
              value={`${origin}/api/ga4/oauth/callback`}
            />
          </>
        )}
      </GuideStep>
      <GuideStep
        title="Copy the client ID and client secret"
        shot={SHOTS.googleClientCreated}
      >
        <p>
          Google shows both in a dialog once the client is created. Copy them
          before you click OK: after that, Google never shows the secret again.
          If you lose it, add a new secret to the same client.
        </p>
      </GuideStep>
      {everyApp ? (
        <GuideStep title="Give them to Every App">
          <p>
            In Every App, open Manage workspace → Providers and paste them under
            Google. Or run this from your Every App checkout:
          </p>
          <CopyValue
            label="Command"
            value="pnpm everyapp secret set GOOGLE_WORKSPACE_CLIENT_ID GOOGLE_WORKSPACE_CLIENT_SECRET"
          />
          <StepLink
            url="https://everyapp.com/docs/providers/google#connect-accounts"
            label="How to add a provider"
          />
        </GuideStep>
      ) : (
        <GuideStep title="Add them to YummySEO">
          <SecretPlaces names={["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]}>
            <p>
              YummySEO also needs <code>BETTER_AUTH_SECRET</code>, at least 32
              random characters, to encrypt Google's tokens. Docker and the
              Cloudflare setup with password accounts make one for you. If yours
              has none, add it the same way with a value from:
            </p>
            <CopyValue label="Command" value="openssl rand -base64 32" />
          </SecretPlaces>
        </GuideStep>
      )}
    </GuidePart>
  );
}

/** For members: connecting Google and picking a property is for admins. */
export function AskAdminStep() {
  return (
    <GuideStep title="Ask an owner or admin to connect it">
      <p>
        Only organization owners and admins can connect Google and pick a
        project's property. Send them this page. Once they connect it, you see
        the project's data too.
      </p>
    </GuideStep>
  );
}
