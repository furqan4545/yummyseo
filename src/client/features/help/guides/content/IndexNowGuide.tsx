import { Link } from "@tanstack/react-router";
import {
  type GuideProps,
  CopyValue,
  GuidePart,
  GuideStep,
  GuideTroubles,
  ProjectPageLink,
  StepLink,
} from "@/client/features/help/guides/GuideParts";
import { guideLink } from "@/client/features/help/guides/guideLinks";
import { SHOTS } from "@/client/features/help/guides/shots";

// The same prompt the IndexNow card suggests.
const AGENT_PROMPT = "Submit the pages I just published to IndexNow.";
const BING_WEBMASTER_TOOLS = "https://www.bing.com/webmasters";

/**
 * IndexNow needs no deployment keys, so this reads the same on the hosted
 * app, behind Every App and self-hosted. It's set up per project, and the
 * setup status has nothing for it, so no part folds away.
 */
export function IndexNowGuide({ status: _status }: GuideProps) {
  return (
    <>
      <GuidePart
        title="Create the project's key"
        description="IndexNow tells Bing about new and updated pages as soon as you publish them, instead of waiting for it to crawl your site. Bing also powers DuckDuckGo and Yahoo results. Google doesn't use IndexNow. It's free, needs no account or API key, and you set it up once per project."
      >
        <GuideStep title="Open the IndexNow card in Integrations">
          <p>
            Open your project's settings (the gear beside its name), then
            Integrations, and scroll to the IndexNow card.
          </p>
          <ProjectPageLink
            page="/p/$projectId/settings/integrations"
            label="Open Integrations"
          />
        </GuideStep>
        <GuideStep
          title="Add your website if the card asks for it"
          shot={SHOTS.appIndexNow}
        >
          <p>
            If the card says Add your website first, click General settings.
            Type your site's address under Website, such as example.com, and
            click Save changes.
          </p>
          <p>
            If the project has no site audit yet, adding a website also starts a
            50-page scan of your site, as the note under the field says.
          </p>
          <ProjectPageLink
            page="/p/$projectId/settings"
            label="Open General settings"
          />
        </GuideStep>
        <GuideStep title="Click Set up IndexNow">
          <p>
            Click the Integrations tab, then Set up IndexNow on the IndexNow
            card. It creates the project's key: a code that proves the site is
            yours. The key isn't a secret, because anyone can open the file it
            goes in.
          </p>
        </GuideStep>
      </GuidePart>
      <GuidePart
        title="Put the key file on your site"
        description="Once per project. Search engines check this file to know the pages you send are yours."
      >
        <GuideStep title="Click Download key file">
          <p>
            You get a small text file named after the key, holding only the key.
            Keep its name, and don't add anything to it.
          </p>
        </GuideStep>
        <GuideStep title="Upload the file to the root of your site">
          <p>
            The root is your site's top folder, so the file opens right after
            your domain, at the addresses the card lists. Your domain with and
            without www each need the file, unless one forwards to the other.
          </p>
          <ul>
            <li>
              A site built from code: put it in the folder your site serves
              as-is, often called <code>public</code> or <code>static</code>.
            </li>
            <li>
              WordPress: upload it to the folder that holds{" "}
              <code>wp-config.php</code>, with your host's file manager or SFTP
              (a way to copy files to your server). SEO plugins like Rank Math
              can also submit to IndexNow for you.
            </li>
            <li>
              Webflow, Shopify, Squarespace, Wix and other website builders
              usually can't add files there. See If something goes wrong, below.
            </li>
          </ul>
        </GuideStep>
        <GuideStep title="Click Check again until each address says Found">
          <p>
            The card checks each address when it opens, so click Check again
            after uploading. When every address it lists says Found, the step
            changes to Your key file is set up.
          </p>
        </GuideStep>
      </GuidePart>
      <GuidePart
        title="Submit pages when they change"
        description="Each time you publish or update pages. YummySEO doesn't send pages by itself: not after a site audit, and not on a schedule."
      >
        <GuideStep title="Paste the pages that changed under URLs, one per line">
          <p>
            Use full addresses, such as https://example.com/new-page. Send only
            pages you added, changed, redirected or removed, not your whole
            site.
          </p>
        </GuideStep>
        <GuideStep title="Click Submit to IndexNow">
          <p>
            A message says how many went through, such as Submitted 3 URLs. Bing
            and the other IndexNow engines then know to recrawl those pages. If
            your site is in Bing Webmaster Tools, it shows what Bing received.
          </p>
          <StepLink
            url={BING_WEBMASTER_TOOLS}
            label="Open Bing Webmaster Tools"
          />
        </GuideStep>
        <GuideStep title="Let your AI agent submit them instead">
          <p>If your AI agent is connected to YummySEO, ask it:</p>
          <CopyValue label="Prompt" value={AGENT_PROMPT} />
          <p>If it can edit your site's code, it can add the key file too.</p>
          <p>
            <Link className="o-ws-link" {...guideLink("ai-agent")}>
              Connect your AI agent
            </Link>
          </p>
        </GuideStep>
      </GuidePart>
      <GuideTroubles
        items={[
          {
            problem: "An address says Not found",
            fix: "The file isn't at the root yet, or its name changed. Open the address from the card in your browser: it should show only the key. Upload the file again, then click Check again.",
          },
          {
            problem:
              "It says Should contain only the key, or The key wasn't accepted",
            fix: "The address shows something besides the key: extra text, or a web page your site shows instead of the file. Upload the downloaded file again, unchanged, then try again.",
          },
          {
            problem:
              "It says Redirects. The file must load at this address itself",
            fix: "Your site sends that address somewhere else. Search engines want the file at that exact address, so make it load there without a redirect.",
          },
          {
            problem: "It says Couldn't check right now",
            fix: "Bot protection, a server error or a slow server got in the way of the check. The file may be fine, and you can still submit. Click Check again later.",
          },
          {
            problem: "It says Couldn't reach this address",
            fix: "Neither address loaded when YummySEO checked. Make sure the Website in General settings is your site's real address and the site is online, then click Check again.",
          },
          {
            problem: "Submitting says No key file at the root of …",
            fix: "That address has no copy of the file. Each address your pages are on needs its own, including subdomains such as blog.example.com, which the card doesn't check. Upload the same file to that address's root, then submit again.",
          },
          {
            problem:
              "Submitting says Search engines are refusing submissions right now",
            fix: "Search engines sometimes limit requests from shared hosting, whatever the site. Wait a while, then try again, and send only pages that changed.",
          },
          {
            problem: "It says Skipped 1 URL not on example.com",
            fix: "Only full addresses on the project's website and its subdomains are sent, such as https://example.com/page. Check that each line starts with https://, or submit another site's pages from its own project.",
          },
          {
            problem: "Your site builder can't add files at the root",
            fix: "Check whether your builder already supports IndexNow. If your site runs through Cloudflare, turn on Crawler Hints in Cloudflare's caching settings and it submits changed pages for you.",
          },
          {
            problem: "Your site already has an IndexNow key from a plugin",
            fix: "Add YummySEO's file as well. A site can host more than one key, and each keeps working.",
          },
        ]}
      />
    </>
  );
}
