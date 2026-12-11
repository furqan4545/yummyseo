import { Link } from "@tanstack/react-router";
import {
  CopyValue,
  type GuideProps,
  GuidePart,
  GuideStep,
  GuideTroubles,
  SecretPlaces,
  StepLink,
} from "@/client/features/help/guides/GuideParts";
import { SHOTS } from "@/client/features/help/guides/shots";
import {
  isEveryAppClientAuthMode,
  isHostedClientAuthMode,
} from "@/lib/auth-mode";
import { SEO_DATA_SETTINGS_ROUTE } from "@/shared/dataforseo-access";

const PRICING_URL = "https://dataforseo.com/pricing";
const REGISTER_URL = "https://app.dataforseo.com/register";
const API_ACCESS_URL = "https://app.dataforseo.com/api-access";

/**
 * Getting a DataForSEO API login, the same in every way YummySEO runs. Behind
 * Every App there's no SEO data page to show the balance on.
 */
function AccountSteps({ everyApp = false }: { everyApp?: boolean }) {
  return (
    <>
      <GuideStep title="Check what DataForSEO costs">
        <p>
          DataForSEO is a paid API, separate from YummySEO. It&apos;s pay as you
          go: you add money to a balance, and each request YummySEO sends takes
          a small amount from it. There&apos;s no subscription. New accounts get
          $1 of trial credit, and the smallest top-up after that is $50. The
          pricing page shows what each kind of request costs.
        </p>
        <p>
          Keyword Research, Domain Overview, Backlinks, Rank Tracking, Local
          SEO, Prompt Research, Prompt Explorer, Prompt Tracking and the
          Lighthouse checks in Site Audit use it. Everything else works without
          it.
        </p>
        <StepLink url={PRICING_URL} label="See DataForSEO's prices" />
      </GuideStep>
      <GuideStep
        title="Create a DataForSEO account"
        shot={SHOTS.dataforseoRegister}
      >
        <p>
          Pick Personal email or Business email: either one starts with $1 of
          trial credit. Then finish any verification DataForSEO asks for. It
          refuses API requests from an account that isn&apos;t verified.
        </p>
        <StepLink url={REGISTER_URL} label="Create an account" />
      </GuideStep>
      <GuideStep title="Add funds when the trial credit runs out">
        <p>
          Add money to your balance in DataForSEO&apos;s dashboard.
          {everyApp
            ? null
            : " Once your key is in YummySEO, the SEO data page shows what's left as Balance."}
        </p>
      </GuideStep>
      <GuideStep title="Copy your API login and API password">
        <p>
          Open API Access in DataForSEO and copy both. The API password
          isn&apos;t the password you sign in with. DataForSEO shows it for the
          first 24 hours after you sign up. After that, click Send by e-mail and
          it goes to your account&apos;s email.
        </p>
        <p>
          The API login is a code DataForSEO made for you, or your email address
          on older accounts. Copy it exactly as shown.
        </p>
        <StepLink url={API_ACCESS_URL} label="Open API Access" />
      </GuideStep>
    </>
  );
}

/** Behind Every App the gateway holds the key: an owner or admin sets it. */
function EveryAppGuide({ status }: GuideProps) {
  return (
    <>
      <GuidePart
        title="Add DataForSEO to Every App"
        description="Once per gateway, by an owner or admin. There's no SEO data page here: your Every App gateway holds the key for everyone. If you aren't an owner or admin, send them this page. No DataForSEO account? The last step uses treg instead."
        done={status.dataforseo}
        doneLabel="Your Every App gateway already has a DataForSEO key or a treg token."
      >
        <AccountSteps everyApp />
        <GuideStep title="Give the key to Every App">
          <p>
            From your Every App checkout, run this. It asks for the value
            without showing what you type.
          </p>
          <CopyValue
            label="Command"
            value="pnpm everyapp secret set DATAFORSEO_API_KEY"
          />
          <p>
            For the value, type your API login, a colon, then your API password,
            with no spaces, like <code>login:password</code>. The change is live
            at once: reload YummySEO and the pages that need DataForSEO unlock.
          </p>
        </GuideStep>
        <GuideStep title="Or use treg instead of a DataForSEO account">
          <p>
            treg sells the same DataForSEO requests one at a time, from a
            prepaid balance. Create a team at treg, copy its API token, and set
            it with this command instead (Gateway 0.4.2 or later). Every App
            uses treg only when it has no DataForSEO key.
          </p>
          <CopyValue
            label="Command"
            value="pnpm everyapp secret set TREG_API_TOKEN"
          />
          <StepLink url="https://treg.to" label="Open treg" />
        </GuideStep>
      </GuidePart>
      <GuideTroubles
        items={[
          {
            problem:
              "A page says DataForSEO isn't set up on your Every App gateway",
            fix: "Nobody has set the key yet, or DataForSEO refused it. Set it again with the command above. Use the API password from API Access, not your sign-in password.",
          },
          {
            problem: "Your treg balance is empty",
            fix: "Add money to your treg balance at treg.to, then try again.",
          },
        ]}
      />
    </>
  );
}

export function DataforseoGuide({ status }: GuideProps) {
  if (isEveryAppClientAuthMode() || !status.dataforseoOwnKeys) {
    return <EveryAppGuide status={status} />;
  }
  const hosted = isHostedClientAuthMode();
  const selfHosted = !hosted;
  return (
    <>
      {selfHosted && !status.dataforseoKeysStorable ? (
        <GuidePart
          title="Let YummySEO store keys"
          description="Once per YummySEO, by whoever runs it. Until then, the SEO data page can't save a key. To give every workspace one shared account instead, see docs/DATAFORSEO_API_KEY.md in the YummySEO folder."
          done={status.dataforseo}
          doneLabel="This YummySEO already has a DataForSEO key that every workspace uses. Do this part only if a workspace wants its own account."
        >
          <GuideStep title="Make a random secret">
            <p>
              Run this in a terminal. It prints 64 random characters:
              that&apos;s the value. YummySEO needs at least 32.
            </p>
            <CopyValue label="Command" value="openssl rand -hex 32" />
          </GuideStep>
          <GuideStep title="Add it to YummySEO as DATAFORSEO_KEYS_SECRET">
            <SecretPlaces
              names={["DATAFORSEO_KEYS_SECRET"]}
              docker="nothing to add. YummySEO makes this secret the first time it starts and keeps it."
              auditWorker
            >
              <p>
                Keep the value once it&apos;s set. If it changes, YummySEO
                can&apos;t read the keys saved with it, and each workspace has
                to save its key again.
              </p>
            </SecretPlaces>
          </GuideStep>
        </GuidePart>
      ) : null}
      <GuidePart
        title="Get a DataForSEO API login"
        description={
          hosted
            ? "Optional. Here, SEO data comes with your YummySEO plan: each request uses your plan's credits. With your own key, DataForSEO bills your account instead, and YummySEO charges no credits for those requests."
            : "Whoever pays for SEO data does this once."
        }
        done={selfHosted ? status.dataforseo : status.dataforseoOwnKey}
        doneLabel={
          selfHosted
            ? "This workspace already gets SEO data, so you don't need an account of your own."
            : "This workspace already uses its own DataForSEO account."
        }
      >
        <AccountSteps />
      </GuidePart>
      <GuidePart
        title="Add your key to YummySEO"
        description="Only the workspace owner can do this. It's once per workspace, and everyone in it can then use SEO data."
        done={selfHosted ? status.dataforseo : status.dataforseoOwnKey}
        doneLabel={
          selfHosted
            ? "SEO data is on for this workspace."
            : "This workspace's own DataForSEO key is saved."
        }
      >
        <GuideStep title="Go to SEO data" shot={SHOTS.appSeoDataSettings}>
          <p>In the sidebar, click SEO data, near the bottom.</p>
          <p>
            <Link className="o-ws-link" to={SEO_DATA_SETTINGS_ROUTE}>
              Go to SEO data
            </Link>
          </p>
        </GuideStep>
        <GuideStep title="Paste the API login and API password">
          <p>
            Under Use your own DataForSEO key, paste each one into its field.
          </p>
        </GuideStep>
        <GuideStep title="Click Save key">
          <p>
            YummySEO checks the key with DataForSEO before saving it, and stores
            it encrypted. Source then says Your DataForSEO account, and the
            pages that asked for a DataForSEO key unlock.
          </p>
        </GuideStep>
      </GuidePart>
      <GuideTroubles
        items={[
          {
            problem: "DataForSEO didn't accept this login and password",
            fix: "Copy both again from API Access. Use the API password, not the password you sign in with. If you signed up more than 24 hours ago, click Send by e-mail there to get it. If both are right, finish verifying your DataForSEO account: it refuses requests until you do.",
          },
          {
            problem: "Couldn't reach DataForSEO to check this key",
            fix: "YummySEO couldn't reach DataForSEO just then. Wait a moment and click Save key again.",
          },
          {
            problem: "Only the workspace owner can change the DataForSEO key",
            fix: "Send this page to the owner of your workspace. Once they save a key, SEO data works for everyone in it.",
          },
          {
            problem: "A page says the DataForSEO account is out of balance",
            fix: "Your DataForSEO balance is used up. Add funds in DataForSEO, then try again.",
          },
          {
            problem: "This server can't store keys yet",
            fix: hosted
              ? "Saving your own key isn't turned on here yet. SEO data keeps working on your plan's credits."
              : "Whoever runs YummySEO needs to do the Let YummySEO store keys part of this guide first.",
          },
          ...(hosted
            ? [
                {
                  problem: "A page says Unlock and asks for a paid plan",
                  fix: "Brand Lookup, Prompt Explorer and Prompt Research are part of the paid plans. Your own DataForSEO key opens them too: DataForSEO bills you for their requests instead.",
                },
              ]
            : [
                {
                  problem:
                    "This server can no longer read the workspace's saved DataForSEO key",
                  fix: "DATAFORSEO_KEYS_SECRET changed, so YummySEO can't read the saved key. Save the key again under SEO data, and keep the secret the same from now on.",
                },
              ]),
        ]}
      />
    </>
  );
}
