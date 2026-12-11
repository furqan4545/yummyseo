import {
  type GuideProps,
  GuidePart,
  GuideStep,
  GuideTroubles,
  ProjectPageLink,
  SecretPlaces,
  StepLink,
} from "@/client/features/help/guides/GuideParts";
import { Link } from "@tanstack/react-router";
import { guideLink } from "@/client/features/help/guides/guideLinks";
import { SHOTS } from "@/client/features/help/guides/shots";

const CLOUD = "https://console.cloud.google.com";
const PRICING_URL =
  "https://developers.google.com/maps/billing-and-pricing/pricing";
const QUOTAS_URL = `${CLOUD}/project/_/google/maps-apis/quotas`;

/**
 * The deployment's own Map Tiles key (GOOGLE_MAPS_API_KEY), which draws the
 * map under Local SEO's grid and in reports. Hidden on the hosted app, where
 * the key is ours.
 */
export function GoogleMapsGuide({ status }: GuideProps) {
  return (
    <>
      <GuidePart
        title="Create a Google Maps key"
        description="Once per YummySEO, by whoever runs it, in Google Cloud. Google sends no map until the project has a billing account with a payment method."
        done={status.googleMaps}
        doneLabel="This YummySEO already has a Google Maps key."
      >
        <GuideStep title="Check what the map will cost">
          <p>
            The map is optional. Without it, Local SEO still checks rankings and
            shows a pin for each point, on a plain background with a note that
            says Map unavailable. Reports draw the grid without a map.
          </p>
          <p>
            With it, Google bills you for map tiles, the small squares a map is
            made of. Each map view loads several, and so does each opening of a
            Local SEO report with a map, including by people you share it with.
            Ranking checks are separate: they use DataForSEO credits, not this
            key.
          </p>
          <StepLink url={PRICING_URL} label="See Google Maps pricing" />
        </GuideStep>
        <GuideStep title="Pick a Google Cloud project, or create one">
          <p>
            Pick one in the project picker at the top of Google Cloud. The
            project you use for Search Console works too. To start a new one,
            open Create a project, name it and click Create.
          </p>
          <StepLink url={`${CLOUD}/projectcreate`} label="Create a project" />
        </GuideStep>
        <GuideStep title="Turn on billing for the project">
          <p>
            Google requires billing on every project that uses Maps, and sends
            no map tiles without it. Open Billing with your project picked at
            the top, and link a billing account to it. If you have none, Google
            walks you through creating one and adding a payment method.
          </p>
          <StepLink
            url={`${CLOUD}/project/_/billing/enable`}
            label="Open Billing"
          />
        </GuideStep>
        <GuideStep
          title="Turn on the Map Tiles API"
          shot={SHOTS.mapTilesEnable}
        >
          <p>
            Check that your project is picked at the top, then click Enable. If
            the button says Manage, it's already on.
          </p>
          <StepLink
            url={`${CLOUD}/apis/library/tile.googleapis.com`}
            label="Open the Map Tiles API"
          />
        </GuideStep>
        <GuideStep title="Create an API key" shot={SHOTS.createApiKey}>
          <p>
            Open Credentials, click Create credentials, then API key. An API key
            works like a password that lets YummySEO ask Google for the map. If
            a Create API key panel opens, select Map Tiles API in its API
            restrictions list, then click Create. Copy the key Google shows.
          </p>
          <StepLink
            url={`${CLOUD}/apis/credentials`}
            label="Open Credentials"
          />
        </GuideStep>
        <GuideStep title="Limit the key to the Map Tiles API">
          <p>
            Click the key's name in the list. Under API restrictions, select Map
            Tiles API and nothing else, then click Save. If someone copies the
            key, it can't be used for other paid Google services.
          </p>
          <p>
            Leave Application restrictions at None. Don't choose Websites: the
            requests come from YummySEO's server, not your browser, so Google
            would refuse them. If your server has a fixed outgoing IP address,
            you can allow only that one under IP addresses. Cloudflare has none
            by default, so leave it at None there.
          </p>
        </GuideStep>
        <GuideStep title="Set a daily limit (optional)">
          <p>
            To put a hard cap on the bill, open Quotas, choose Map Tiles API,
            and lower its per-day limits. Once a limit is reached, the map stops
            loading until it resets at midnight Pacific time; ranking checks
            keep working. A budget alert only warns you: it doesn't stop the
            charges.
          </p>
          <StepLink url={QUOTAS_URL} label="Open Quotas" />
        </GuideStep>
      </GuidePart>
      <GuidePart
        title="Add the key to YummySEO"
        description="By whoever runs this YummySEO. The key stays on the server: the browser never sees it."
        done={status.googleMaps}
        doneLabel="This YummySEO has a Google Maps key."
      >
        <GuideStep title="Add GOOGLE_MAPS_API_KEY, then restart">
          <SecretPlaces names={["GOOGLE_MAPS_API_KEY"]} />
        </GuideStep>
      </GuidePart>
      <GuidePart title="See the map">
        <GuideStep title="Open Local SEO and pick a business">
          <p>
            In the sidebar, under My Site, click Local SEO. Open a business you
            track, or click Add business and search for one. You don't need to
            run a check: the grid shows Google's map under its pins, with the
            Google Maps logo in the corner. If Local SEO was already open,
            reload the page.
          </p>
          <p>
            Add business searches Google through DataForSEO, so it needs SEO
            data first.{" "}
            <Link {...guideLink("dataforseo-api-key")} className="o-ws-link">
              DataForSEO setup guide
            </Link>
          </p>
          <ProjectPageLink
            page="/p/$projectId/local-seo"
            label="Open Local SEO"
          />
        </GuideStep>
      </GuidePart>
      <GuideTroubles
        items={[
          {
            problem: "The map says Map unavailable",
            fix: "Check that GOOGLE_MAPS_API_KEY is set and YummySEO was restarted, that billing is on, and that the Map Tiles API is on in the same project as the key. Then check the key's restrictions: API restrictions must include Map Tiles API, and Application restrictions must not be Websites. Click the arrow beside the note to try again.",
          },
          {
            problem: "The map worked, then stopped",
            fix: (
              <>
                A daily limit was probably reached, or the billing account has a
                problem. Check Quotas and Billing in Google Cloud, or wait for
                the limit to reset at midnight Pacific time.
                <StepLink url={QUOTAS_URL} label="Open Quotas" />
              </>
            ),
          },
        ]}
      />
    </>
  );
}
