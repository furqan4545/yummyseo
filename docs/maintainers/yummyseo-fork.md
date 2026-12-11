# The YummySEO fork

YummySEO is a fork of OpenSEO (github.com/every-app/open-seo, MIT), forked at
release v0.1.34. The git remote `upstream` points at OpenSEO.

## What is renamed

`scripts/yummyseo/rebrand.mjs` rewrites `src/`, `tests/` and
`.agents/skills/setup-openseo/` (the app bundles that skill as its agent setup
prompt):

- the product name "OpenSEO" / "Open SEO" becomes "YummySEO"
- `app.openseo.so` becomes `yummyseo.com`, `www.openseo.so` becomes
  `www.yummyseo.com`, and `openseo.so` becomes `yummyseo.com`, including the
  escaped forms in regexes

It keeps upstream's names for everything people don't see, so upstream merges
stay small: code identifiers (`createOpenSeoMcpServer`), env vars (`OPENSEO_*`),
the package and Worker names (`open-seo`, `open-seo-audit`), cookie and
localStorage keys, theme names, and test hosts (`open-seo.test`).

The logo files in `src/public/` are rendered by `scripts/yummyseo/brand/make-logo.mjs`
from the same sunburst as yummyseo.com. The 16 and 32 px favicons use a
simplified mark (no ring, thicker rays) so they stay readable.

## Not renamed yet

- `plugins/openseo`, `.claude-plugin/`, `.cursor-plugin/`, `server.json`: the
  agent plugin and registry entries. YummySEO already has its own Claude Code
  plugin (the one yummyseo.com offers); the two need merging before either is
  published.
- `docs/` and `web/`: upstream's documentation and marketing site. The app links
  to `yummyseo.com/docs/...` pages, which need writing.
- `README.md` is YummySEO's; upstream's is in `UPSTREAM-README.md`.

## Switched off because they belonged to OpenSEO

- "Add to ChatGPT" and "Add to Claude" (`src/client/features/ai-mcp/agentInstalls.ts`):
  they installed OpenSEO's ChatGPT app and Claude directory connector. Hidden
  until YummySEO has its own listings; set `href` to turn each back on.
- The ChatGPT app verification token (`src/routes/[.well-known]/openai-apps-challenge.ts`)
  now answers 404.
- Self-hosted telemetry (`src/server/lib/self-host-telemetry.ts`) sent to
  OpenSEO's PostHog project. Off until a YummySEO key is set.

## Before launch

These need a decision or an account, not just code:

1. **Terms and privacy.** Sign-up records acceptance of the terms at
   `yummyseo.com/terms-and-conditions` and `yummyseo.com/privacy`, which don't
   exist yet. Publish both, then set the version and date in `src/shared/terms.ts`.
2. **Plans and pricing.** The in-app assistant's fact sheet
   (`src/server/features/sam/openseo-fact-sheet.md`) and the plan copy still
   describe OpenSEO's plans, trial credits and refund policy, now under the
   YummySEO name. Rewrite them once YummySEO's plans and Autumn products exist.
3. **Support email.** `support@yummyseo.com` appears in 9 places. Set up a
   mailbox or Cloudflare Email Routing for it.
4. **Agent plugin and connector.** The app's plugin (`plugins/openseo`) and the
   free YummySEO Claude Code plugin on yummyseo.com need one name or a merge.
   After that, update the setup prompt (`.agents/skills/setup-openseo/SKILL.md`
   still points at OpenSEO's ChatGPT app and plugin marketplace),
   `agentUpdatePrompt.md`, the `npx skills add` command on `/ai`, and the
   `href`s in `agentInstalls.ts`.
5. **Repository and community.** The Help page, the assistant's fact sheet and
   the self-hosting docs links point at `github.com/every-app/open-seo` and
   OpenSEO's Discord. Point them at YummySEO's own, or remove them.
6. **Docs pages.** The app links to pages on yummyseo.com that need writing:
   `/docs/mcp`, `/docs/chatgpt`, `/docs/agent-setup`, `/docs/claude-code-plugin`,
   `/docs/codex-plugin`, `/docs/crawler`, `/docs/ai-visibility`,
   `/docs/skills/setup` and one page per skill under `/docs/skills/`, `/pricing`,
   and the blog posts `/blog/google-search-console-setup` and
   `/blog/state-of-rank-tracking-november-2026`.
7. **Hosted-only accounts.** Each needs YummySEO's own account or removing:
   Stripe Projects (`openseo/api` provider), Trustpilot invitations, Every App
   (`everyapp.config.ts`, Move to Every App), the crawler's Web Bot Auth key
   and registration, PostHog and its `www.yummyseo.com/a` proxy, Meta and Dub
   referrals.
8. **Deploy config.** `deploy/alchemy/alchemy.run.ts` and the wrangler files
   still name OpenSEO's production domains and Workers.

Optional: API keys start with `oseo_` (`src/lib/auth-api-key.ts`), and the
legacy Docker banner links to upstream's migration guide.

## Taking an upstream release

```sh
git fetch upstream --tags
git merge v0.1.35                       # the release to take
# Resolve conflicts by taking upstream's line, then:
node scripts/yummyseo/rebrand.mjs       # renames whatever the release added
node scripts/yummyseo/rebrand.mjs --check   # must report 0 files
pnpm types:check && pnpm test
```

Conflicts only appear on lines upstream changed that also carry the name or a
domain; taking upstream's version and re-running the script resolves them.
