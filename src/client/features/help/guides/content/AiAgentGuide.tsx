import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  CopyValue,
  type GuideProps,
  GuidePart,
  GuideStep,
  GuideTroubles,
  StepLink,
} from "@/client/features/help/guides/GuideParts";
import { guideLink } from "@/client/features/help/guides/guideLinks";
import { SHOTS } from "@/client/features/help/guides/shots";
import {
  getClientAuthMode,
  isEveryAppClientAuthMode,
  isHostedClientAuthMode,
  usesBetterAuthClient,
} from "@/lib/auth-mode";

const COACH_DOCS_URL = "https://yummyseo.com/docs/skills/seo-coach";
const ACCESS_DOCS_URL =
  "https://github.com/every-app/open-seo/blob/main/docs/SELF_HOSTING_CLOUDFLARE_OPERATIONS.md#through-cloudflare-access";

/**
 * Connecting an AI agent over MCP: the setup prompt, or /mcp by hand. Sign-in
 * follows the auth mode; behind Every App the agent uses the gateway instead.
 */
export function AiAgentGuide({ status }: GuideProps) {
  const needsData = !status.dataforseo;
  if (isEveryAppClientAuthMode())
    return <EveryAppPart coach={<CoachStep needsData={needsData} />} />;
  const coach = <CoachStep needsData={needsData} setupPrompt />;

  const mode = getClientAuthMode();
  const accounts = usesBetterAuthClient();
  const mcpUrl = `${window.location.origin}/mcp`;
  const addCommand = `claude mcp add --transport http --scope user yummyseo ${mcpUrl}`;
  const signIn =
    mode === "local_noauth" ? null : (
      <GuideStep title="Approve the sign-in in your browser">
        {accounts ? (
          <p>
            Your agent opens YummySEO in your browser. Sign in if it asks, then
            click Allow. If you're in more than one workspace, pick the one to
            connect first: the connection only works there. If you then see Open
            app, click it to go back to your agent. An agent that can't open a
            browser uses an API key instead: see Create an API key below.
          </p>
        ) : (
          <p>
            Your agent opens your Cloudflare Access sign-in in your browser.
            Sign in the same way you do to open YummySEO.
          </p>
        )}
      </GuideStep>
    );

  return (
    <>
      <GuidePart
        title="Connect with the setup prompt"
        description="The easy way. Your agent connects YummySEO, adds its SEO skills, and tells you anything you need to do yourself."
      >
        <AgentSetupStep shot />
        <GuideStep title="Click Copy setup prompt">
          <p>
            It copies instructions for your agent, with this YummySEO's address
            already in them.
          </p>
        </GuideStep>
        <GuideStep title="Paste it into your agent and send it">
          <p>
            Use Claude Code, ChatGPT, Grok Bot, Hermes, OpenClaw or any other
            agent that supports MCP, the standard way agents connect to outside
            tools.
          </p>
          <p>
            In a regular ChatGPT chat it can't set anything up itself, so it
            gives you the steps to follow instead.
          </p>
        </GuideStep>
        {signIn}
        {coach}
      </GuidePart>
      <GuidePart
        title="Connect any MCP client by hand"
        description="If the setup prompt can't set up your agent, or you'd rather do it yourself. This adds YummySEO's tools but not its skills: you can still ask for research in plain words."
      >
        <GuideStep title="Copy the MCP server URL" shot={SHOTS.appAgentUrl}>
          <p>
            This is the address your agent connects to. Agent setup shows it
            too, under Connection details.
          </p>
          <CopyValue label="MCP server URL" value={mcpUrl} />
        </GuideStep>
        <GuideStep title="Add it to your agent as a new MCP server">
          <p>
            Open your agent's MCP or connector settings and add a server with
            this URL. If it asks for a type, choose HTTP (some agents call it
            Streamable HTTP). In Claude Code, run this instead:
          </p>
          <CopyValue label="Claude Code command" value={addCommand} />
          {mode === "local_noauth" ? (
            <p>
              This YummySEO has no sign-in, so your agent connects right away.
            </p>
          ) : null}
        </GuideStep>
        {signIn}
        {accounts ? (
          <>
            <GuideStep title="Create an API key if your agent can't sign in">
              <p>
                Some agents, such as remote ones like Hermes, can't open a
                browser. Open Settings, and under API keys click Create API key.
                Name it, click Create, and copy the key: it's shown only once.
                The key acts as you, in the workspace you're in when you create
                it.
              </p>
              <p>
                <Link to="/settings" className="o-ws-link">
                  Open Settings
                </Link>
              </p>
            </GuideStep>
            <GuideStep title="Add the key to your agent">
              <p>
                In your agent's MCP settings, add a header named Authorization
                with the value Bearer, a space, then your key. Keep the key in
                your agent's settings or an environment variable, never in a
                chat. In Claude Code, run:
              </p>
              <CopyValue
                label="Claude Code command with a key"
                value={`${addCommand} --header "Authorization: Bearer YOUR_API_KEY"`}
              />
            </GuideStep>
          </>
        ) : null}
      </GuidePart>
      <GuideTroubles
        items={[
          ...(mode === "local_noauth"
            ? []
            : [
                {
                  problem:
                    "Sign-in fails, or your agent says it isn't signed in",
                  fix: "Remove YummySEO from your agent, add it again and sign in once more. In Claude Code, run /mcp, pick the YummySEO server and sign in from there.",
                },
              ]),
          ...(accounts
            ? [
                {
                  problem: "It's connected to the wrong workspace",
                  fix: "Each connection belongs to the workspace you picked when you clicked Allow. Connect again and pick the other workspace on that page. For an API key, switch workspace first, then create a new key.",
                },
              ]
            : []),
          ...(mode === "cloudflare_access"
            ? [
                {
                  problem: "Your agent gets a login page, or shows no tools",
                  fix: (
                    <>
                      Managed OAuth has to be on for your Cloudflare Access
                      application, with your agent's redirect addresses allowed.
                      <StepLink
                        url={ACCESS_DOCS_URL}
                        label="How to turn on Managed OAuth"
                      />
                    </>
                  ),
                },
              ]
            : []),
          ...(isHostedClientAuthMode()
            ? []
            : [
                {
                  problem: "ChatGPT can't reach your YummySEO",
                  fix: "ChatGPT on chatgpt.com only connects to a public https address. A YummySEO that runs on your own computer won't work there: use an agent on your computer, such as Claude Code.",
                },
              ]),
          {
            problem: "Your agent says you have no projects",
            fix: "It's still connected. Ask it to create a project for your website; creating one is free.",
          },
        ]}
      />
    </>
  );
}

/** The first step of either way in: open the Agent setup page. */
function AgentSetupStep({ shot }: { shot?: boolean }) {
  return (
    <GuideStep
      title="Open Agent setup"
      shot={shot ? SHOTS.appAgentSetup : undefined}
    >
      <p>In the sidebar, under AI Tools, click Agent setup.</p>
      <p>
        <Link to="/ai" className="o-ws-link">
          Open Agent setup
        </Link>
      </p>
    </GuideStep>
  );
}

/** The last step: a first thing to ask, and what costs money. */
function CoachStep(props: { needsData: boolean; setupPrompt?: boolean }) {
  return (
    <GuideStep title="Ask your agent to use SEO Coach">
      <p>
        Once your agent says it's connected, ask it to use SEO Coach to help you
        choose what to do next.
      </p>
      <StepLink url={COACH_DOCS_URL} label="What SEO Coach does" />
      <p>
        Connecting is free.{" "}
        {props.setupPrompt
          ? "The setup prompt tells your agent not to run paid research while it sets up. "
          : null}
        Research you ask for after that is paid, the same as in the app.
      </p>
      {props.needsData ? (
        <p>
          Most of that research comes from DataForSEO, which isn't connected
          yet.{" "}
          <Link {...guideLink("dataforseo-api-key")} className="o-ws-link">
            Connect DataForSEO
          </Link>
        </p>
      ) : null}
    </GuideStep>
  );
}

/** Behind Every App: the gateway's one MCP address, then the skills. */
function EveryAppPart({ coach }: { coach: ReactNode }) {
  return (
    <GuidePart
      title="Connect your agent to Every App"
      description="Every App has one address for your agent, and it covers YummySEO and your other apps. Connect it once."
    >
      <AgentSetupStep />
      <GuideStep title="Copy the MCP server URL">
        <p>
          Click the copy button beside MCP server URL. This is Every App's
          address, not YummySEO's.
        </p>
      </GuideStep>
      <GuideStep title="Add it to your agent as a new MCP server">
        <p>
          Open your agent's MCP or connector settings and add a server with that
          URL. If it asks you to sign in, use your Every App account.
        </p>
      </GuideStep>
      <GuideStep title="Install the SEO skills">
        <p>
          Run this in a terminal to add YummySEO's skills to your agent. It
          needs Node.js on your computer.
        </p>
        <CopyValue label="Command" value="npx skills add every-app/open-seo" />
      </GuideStep>
      {coach}
    </GuidePart>
  );
}
