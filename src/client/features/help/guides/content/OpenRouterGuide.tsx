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
import { isEveryAppClientAuthMode } from "@/lib/auth-mode";

const OPENROUTER = "https://openrouter.ai";
const MODELS_URL = `${OPENROUTER}/models`;
// The model without OPENROUTER_MODEL: src/server/lib/openrouter.ts.
const DEFAULT_MODEL = "openai/gpt-5.6-luna";

/**
 * OpenRouter runs SAM, prompt suggestions and website research. Self-hosted,
 * whoever runs YummySEO sets OPENROUTER_API_KEY; behind Every App the gateway
 * holds one key for every app. Hidden on the hosted app, which has its own.
 */
export function OpenRouterGuide({ status }: GuideProps) {
  const everyApp = isEveryAppClientAuthMode();
  // Behind Every App the status only says the gateway can be reached, not
  // that it holds a key, so nothing folds there.
  const done = !everyApp && status.openRouter;
  return (
    <>
      <GuidePart
        title="Get an OpenRouter key"
        description={
          everyApp
            ? "OpenRouter gives you one account and one key for many AI models, and you pay as you go. YummySEO uses it for SAM, its AI agent, and for prompt suggestions and website research."
            : "OpenRouter gives you one account and one key for many AI models, and you pay as you go. YummySEO uses it for SAM, its AI agent, and for prompt suggestions and website research. It's optional: everything else works without it."
        }
        done={done}
        doneLabel="This YummySEO already has an OpenRouter key."
      >
        <GuideStep title="Sign up at OpenRouter" shot={SHOTS.openrouterWelcome}>
          <p>
            Create an account. Once you're in, OpenRouter shows a Welcome
            screen: pick Individual or Organization (you can change it later),
            then click Next to go through it.
          </p>
          <StepLink url={OPENROUTER} label="Open OpenRouter" />
        </GuideStep>
        <GuideStep title="Add credits">
          <p>
            OpenRouter is paid. You buy credits first, and each AI request takes
            its cost from them. YummySEO's default model isn't free, so add
            credits before you start. OpenRouter also charges a fee when you buy
            credits; its pricing page has the details.
          </p>
          <StepLink
            url={`${OPENROUTER}/settings/credits`}
            label="Add credits"
          />
          <StepLink
            url={`${OPENROUTER}/pricing`}
            label="See OpenRouter pricing"
          />
        </GuideStep>
        <GuideStep title="Create a key and copy it">
          <p>
            Create a new key and name it YummySEO, so you know where it's used.
            You can give it a credit limit, so it never spends more than you
            choose. Copy the key and keep it somewhere safe: anyone who has it
            can spend your credits.
          </p>
          <StepLink
            url={`${OPENROUTER}/settings/keys`}
            label="Open OpenRouter keys"
          />
        </GuideStep>
      </GuidePart>
      {everyApp ? <EveryAppPart /> : <SelfHostedPart done={done} />}
      <GuideTroubles
        items={[
          ...(everyApp
            ? [
                {
                  problem: "SAM or website research fails",
                  fix: "An owner or admin runs pnpm everyapp status from the Every App checkout to see whether the gateway has OPENROUTER_API_KEY, and sets it again if it doesn't. Also check that the OpenRouter account still has credits.",
                },
              ]
            : [
                {
                  problem:
                    "SAM says OPENROUTER_API_KEY is not set for this deployment yet",
                  fix: "YummySEO can't see the key. Check that the name is exactly OPENROUTER_API_KEY, that the line is in the right place for how you run YummySEO, and that you restarted it. Then click Confirm API key.",
                },
                {
                  problem: "Start research, Generate or Prompt Research fails",
                  fix: "Check your balance on OpenRouter's Credits page: requests stop once the credits run out or the key reaches its credit limit. If there are credits, the server logs say what went wrong. Missing required environment variable: OPENROUTER_API_KEY means YummySEO can't see the key.",
                },
              ]),
          {
            problem:
              "AI features stopped working after you set OPENROUTER_MODEL",
            fix: `Copy the model ID exactly as OpenRouter shows it, and pick a model that supports tool calling, which lets it use YummySEO's data: SAM and website research rely on it. Or set it back to ${DEFAULT_MODEL}.`,
          },
        ]}
      />
    </>
  );
}

function SelfHostedPart({ done }: { done: boolean }) {
  return (
    <GuidePart
      title="Add the key to YummySEO"
      description="Once per YummySEO, by whoever runs it."
      done={done}
      doneLabel="This YummySEO has an OpenRouter key."
    >
      <GuideStep title="Save the key as OPENROUTER_API_KEY">
        <SecretPlaces names={["OPENROUTER_API_KEY"]}>
          <p>
            Optional: SAM, prompt suggestions and website research run on{" "}
            <code>{DEFAULT_MODEL}</code>. To use another model, also add{" "}
            <code>OPENROUTER_MODEL=</code> with a model ID from OpenRouter's
            list.
          </p>
          <StepLink url={MODELS_URL} label="Browse OpenRouter models" />
        </SecretPlaces>
      </GuideStep>
      <GuideStep title="Check that SAM answers">
        <p>
          SAM isn&apos;t in the sidebar, so open it with the link below. If it
          says Sam is in beta, click Use Sam anyway. If it then says Turn on AI
          features, click Confirm API key. When the chat opens, ask it something
          short: an answer means the key works.
        </p>
        <ProjectPageLink page="/p/$projectId/sam" label="Open SAM" />
      </GuideStep>
    </GuidePart>
  );
}

function EveryAppPart() {
  return (
    <GuidePart
      title="Give the key to Every App"
      description="Once per gateway, by an owner or admin. Not one? Send them this page. The gateway holds one OpenRouter key for all your apps, and Every App asks for it before YummySEO opens, so it's likely set already: do this to add it or to replace it."
    >
      <GuideStep title="Set the key on the gateway">
        <p>
          From your Every App checkout, run this and paste the key when it asks:
        </p>
        <CopyValue
          label="Command"
          value="pnpm everyapp secret set OPENROUTER_API_KEY"
        />
        <p>
          Optional: SAM, prompt suggestions and website research run on{" "}
          <code>{DEFAULT_MODEL}</code>. To use another model, set YummySEO's own
          OPENROUTER_MODEL to a model ID from OpenRouter's list. On the gateway,
          YummySEO's app name is openseo.
        </p>
        <CopyValue
          label="Model command"
          value="pnpm everyapp secret set OPENROUTER_MODEL --app openseo"
        />
        <StepLink url={MODELS_URL} label="Browse OpenRouter models" />
      </GuideStep>
      <GuideStep title="Reload YummySEO and check that SAM answers">
        <p>
          Reload this page, then open SAM with the link below (it isn&apos;t in
          the sidebar). If it says Sam is in beta, click Use Sam anyway. Then
          ask it something short. An answer means the key works.
        </p>
        <ProjectPageLink page="/p/$projectId/sam" label="Open SAM" />
      </GuideStep>
    </GuidePart>
  );
}
