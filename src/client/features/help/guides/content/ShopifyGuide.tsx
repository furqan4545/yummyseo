import {
  CopyValue,
  type GuideProps,
  GuidePart,
  GuideStep,
  GuideTroubles,
  ProjectPageLink,
  SecretPlaces,
  StepLink,
} from "@/client/features/help/guides/GuideParts";
import { SHOTS } from "@/client/features/help/guides/shots";
import {
  isEveryAppClientAuthMode,
  isHostedClientAuthMode,
} from "@/lib/auth-mode";
import { SHOPIFY_CRAWLER_ACCESS_DOC_URL } from "@/shared/crawler-access";

const SHOPIFY_PREFERENCES_URL =
  "https://admin.shopify.com/online_store/preferences";

/**
 * Shopify crawler access: the store owner creates a signature in Shopify
 * admin and pastes it on the project's Shopify card, and every audit of that
 * domain sends it. Saving one needs CRAWLER_ACCESS_SECRET. Our hosted deploy
 * always sets it and an Every App deploy generates it, so only a self-hosted
 * YummySEO gets the part that asks for it.
 */
export function ShopifyGuide({ status }: GuideProps) {
  const hosted = isHostedClientAuthMode();
  const everyApp = isEveryAppClientAuthMode();
  const selfHosted = !hosted && !everyApp;
  return (
    <>
      {selfHosted ? <CrawlerSecretPart done={status.crawlerAccess} /> : null}
      <GuidePart
        title="Create a signature in Shopify"
        description="Shopify's bot protection can block the site audit's crawler. A signature from the store's Shopify admin tells Shopify you allow it, for one domain and up to 3 months."
      >
        <GuideStep title="In Shopify admin, open Online Store → Preferences">
          <p>
            Sign in to the store if Shopify asks. This needs access to the
            store's Shopify admin, so if the store isn't yours, ask its owner to
            do this part.
          </p>
          <StepLink
            url={SHOPIFY_PREFERENCES_URL}
            label="Open Preferences in Shopify admin"
          />
        </GuideStep>
        <GuideStep title="Click Create signature under Crawler access">
          <p>Scroll down to the Crawler access section.</p>
          <StepLink
            url={SHOPIFY_CRAWLER_ACCESS_DOC_URL}
            label="Read Shopify's crawler access guide"
          />
        </GuideStep>
        <GuideStep title="Enter a name and choose the domain">
          <p>
            Any name works, such as YummySEO. For Domain, choose the one your
            store opens on, exactly as your browser's address bar shows it: with
            www or without. A signature for one doesn't work on the other.
          </p>
        </GuideStep>
        <GuideStep title="Choose the longest time under Valid for">
          <p>
            You can't renew a signature or change its expiry. When it runs out,
            you create a new one.
          </p>
        </GuideStep>
        <GuideStep title="Click Create">
          <p>
            Shopify shows the new signature's values, with a Copy button beside
            Signature-Input and Signature. You need those two in the next part.
            If you close the page, the signature stays in the Crawler access
            list, where you can copy them again.
          </p>
        </GuideStep>
      </GuidePart>
      <GuidePart
        title="Paste it into YummySEO"
        description="In the project for this store. Only owners and admins can save it."
      >
        <GuideStep
          title="Open the project's Integrations and click Connect"
          shot={SHOTS.appShopify}
        >
          <p>
            Open your project's settings (the gear beside its name), then
            Integrations. On the Shopify card, click Connect.
          </p>
          <ProjectPageLink
            page="/p/$projectId/settings/integrations"
            label="Open Integrations"
          />
        </GuideStep>
        <GuideStep
          title="Type the domain you chose in Shopify"
          shot={SHOTS.appShopifyForm}
        >
          <p>
            Put it in Domain, for example <code>store.example.com</code>.
          </p>
        </GuideStep>
        <GuideStep title="Paste Signature-Input and Signature">
          <p>
            Copy each value with its Copy button in Shopify and paste it into
            the field with the same name. The fields hide what you paste, like a
            password. Leave out Signature-Agent: YummySEO sends it for you.
          </p>
        </GuideStep>
        <GuideStep title="Click Save signature">
          <p>
            YummySEO checks that Shopify made the signature for that domain. A
            message says Crawler access saved, and the card lists the domain
            with the date the signature expires. Audits of that domain from any
            project in your organization send it from now on.
          </p>
        </GuideStep>
        <GuideStep title="Run the site audit again">
          <p>
            Audits that already ran don't change. Open Site Audit and click
            Start audit, or click Run again on the report Shopify limited.
          </p>
          <ProjectPageLink page="/p/$projectId/audit" label="Open Site Audit" />
        </GuideStep>
      </GuidePart>
      <GuideTroubles
        items={[
          ...(hosted || status.crawlerAccess
            ? []
            : [
                {
                  problem: "Connect says Crawler access isn't set up yet",
                  fix: everyApp ? (
                    <>
                      The Every App deploy normally creates the secret this
                      needs. An admin sets it from the Every App checkout with
                      this command. Then reload Integrations and click Connect
                      again.
                      <CopyValue
                        label="Command"
                        value="pnpm everyapp secret set CRAWLER_ACCESS_SECRET --app openseo"
                      />
                    </>
                  ) : (
                    "This YummySEO has no CRAWLER_ACCESS_SECRET yet. Whoever runs it does the first part of this guide. Then reload Integrations and click Connect again."
                  ),
                },
              ]),
          {
            problem: "Saving says You do not have access to this resource",
            fix: "Only owners and admins of your organization can save a signature. Ask one of them to paste it for you.",
          },
          {
            problem:
              "It says the signature was created for another domain, or Shopify won't accept it",
            fix: "The domain has to match exactly: www.store.com and store.com are different. Type the domain your store opens on, and in Shopify create a signature for that same domain. Copy both values in full with Shopify's Copy buttons.",
          },
          {
            problem: "Saving says Please check your input and try again",
            fix: "A value changed on the way, such as curly quotes from a document, or Domain has a typo. Type the domain like store.example.com, copy both values again with Shopify's Copy buttons, and paste them straight in.",
          },
          {
            problem:
              "The card, the report or the form says the signature expired",
            fix: "Create a new signature in Shopify. Paste it on the same project's Shopify card with the same domain: it replaces the old one.",
          },
          {
            problem:
              "The report says Shopify limited this crawl despite your signature",
            fix: "Paste the signature again to check it was made for the domain the audit crawled. If it was, Shopify is still slowing this store down: run the audit again later, or with fewer pages.",
          },
          {
            problem: "The report says Shopify refused our crawler",
            fix: `A signature doesn't fix this one. On the report, click Run again with Render JavaScript: it loads the pages in a browser, which Shopify usually lets through. ${
              hosted
                ? "Rendering uses credits, and the cost shows beside the button."
                : "Where rendering isn't set up, the button only says Run again, and a later run sometimes gets through."
            }`,
          },
        ]}
      />
    </>
  );
}

/**
 * The secret that encrypts saved signatures, for whoever runs a self-hosted
 * YummySEO. Docker and the Cloudflare self-host leave it unset.
 */
function CrawlerSecretPart({ done }: { done: boolean }) {
  return (
    <GuidePart
      title="Turn on crawler access"
      description="Once per YummySEO, by whoever runs it, before anyone creates a signature in Shopify."
      done={done}
      doneLabel="This YummySEO can save Shopify signatures."
    >
      <GuideStep title="Make a random secret">
        <p>
          It encrypts the signatures YummySEO saves. Run this in a terminal and
          copy what it prints:
        </p>
        <CopyValue label="Command" value="openssl rand -hex 32" />
        <p>
          Keep it once it's set: a new value makes saved signatures unreadable.
        </p>
      </GuideStep>
      <GuideStep title="Add it to YummySEO">
        <SecretPlaces names={["CRAWLER_ACCESS_SECRET"]} auditWorker />
      </GuideStep>
    </GuidePart>
  );
}
