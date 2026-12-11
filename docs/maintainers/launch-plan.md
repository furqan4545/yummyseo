# Launch plan

YummySEO launches one feature at a time. `src/shared/launch.ts` lists every
feature as on or off. A feature that's off is hidden:

- its sidebar item goes (`src/client/navigation/items.ts`);
- its pages open Site Audit instead (`src/routes/_app/p/$projectId/route.tsx`,
  and `/ai` for Agent setup);
- its MCP tools aren't offered (`src/server/mcp/server.ts`).

Its code stays where it is. Tests run with every feature on
(`src/test-setup/launch-all.ts`), so hidden code keeps building and passing.
Its server functions still answer a signed-in user who calls them directly,
billed in that user's credits like any other call.

To launch a feature: check what it needs below, set it to `true`, deploy, and
check its page and its MCP tools in production.

## Launched

| Day | Feature                        | Notes                                                                 |
| --- | ------------------------------ | --------------------------------------------------------------------- |
| 1   | Site Audit, with the AI report | Free audit as a guest; Google sign-in and AI pages for the AI report. |

## Billing

Hosted YummySEO sells **AI pages** through Stripe Checkout, not Autumn. The
`plans` launch key (Autumn plans, monthly and top-up credits, auto-reload) is
off, so nothing on the launched path calls Autumn: audits run on the free
tier limits, the app shell and billing page read only the AI pages, and
JavaScript rendering (priced in Autumn credits) isn't offered on hosted.

- **Packs**, one-time, never expire, every account starts at 0:
  $1 = 300 pages, $3 = 1,000, $6 = 2,300. Defined once in
  `src/shared/ai-pages.ts` (`PAGE_PACKS`).
- **What runs cost**, worked out in one place, `aiRunPages` in
  `src/shared/audit-ai-report.ts`: the whole-site page review is always Quick
  (DeepSeek) at 1 page per page reviewed; the summary is Quick at 5 pages or
  Sonnet at 175. The server takes no other model.
- **Spending**: a run reserves its pages before the model call, settles them
  once the result is saved and gives them back when it fails. A reservation
  still held after 30 minutes belongs to a run that died and goes back.
  Guests sign in first.
- **Ledger**: `ai_page_balances`, `ai_page_purchases` (one row per Checkout
  Session, so a repeated webhook adds pages once) and `ai_page_reservations`,
  in `src/db/billing.schema.ts` and `src/db/pg/billing.schema.ts`, written
  only by `src/server/billing/ai-pages/AiPagesRepository.ts`.
- **Stripe**: Checkout Sessions are created with inline USD prices, so
  nothing is set up in the Stripe dashboard but the webhook: an endpoint at
  `/api/stripe/webhook` for `checkout.session.completed` and
  `checkout.session.async_payment_succeeded`, signed with
  `STRIPE_WEBHOOK_SECRET`. `STRIPE_SECRET_KEY` creates the sessions.

- **Free crawl quota**: guests and free organizations crawl at most
  `FREE_MONTHLY_CRAWL_PAGES` pages per calendar month (UTC) across their
  audits, set in `src/shared/audit-limits.ts`. Usage is the pages crawled
  by audits started (or continued) this month, read from `audits`; a
  running audit holds its whole page limit until it ends. Starting or
  continuing an audit cuts its page limit to what's left and is refused
  with `CRAWL_QUOTA_EXCEEDED` at 0; retrying failed pages takes nothing.
  Deleting an audit gives its pages back, like the capacity ceiling.

Turning `plans` on brings the Autumn billing back for the features that
still charge credits; launch it before any of them.

## Next, in order

| Feature                             | Key                                                  | Needs before it goes on                                                                                                       |
| ----------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Agent setup (MCP)                   | `agentSetup`                                         | The setup page still points at OpenSEO's plugin marketplace and ChatGPT app (see `yummyseo-fork.md`, item 4).                 |
| Keyword Research and Saved Keywords | `keywordResearch`, `savedKeywords`                   | DataForSEO key and credit prices checked.                                                                                     |
| GSC Insights                        | `gscInsights`                                        | Google must verify the OAuth app for the Search Console and Analytics scopes before people outside the test list can connect. |
| Domain Overview                     | `domainOverview`                                     | DataForSEO.                                                                                                                   |
| Backlinks                           | `backlinks`                                          | DataForSEO backlinks subscription.                                                                                            |
| Rank Tracking                       | `rankTracking`                                       | The scheduled-check cron, and its credit prices.                                                                              |
| Prompt Tracking, Research, Explorer | `promptTracking`, `promptResearch`, `promptExplorer` | OpenRouter and DataForSEO LLM costs checked against credit prices.                                                            |
| Local SEO                           | `localSeo`                                           | Google Maps key (`docs/GOOGLE_MAPS_SETUP.md`).                                                                                |
| Reports                             | `reports`                                            | Shared report pages use the public `/r/` routes.                                                                              |
| Context                             | `context`                                            | Nothing extra.                                                                                                                |
| Dashboard                           | `dashboard`                                          | Turn on once most of its widgets' features are on; until then a project opens Site Audit.                                     |
| Assistant (SAM)                     | `assistant`                                          | Paid AI chat; check its credit prices.                                                                                        |
