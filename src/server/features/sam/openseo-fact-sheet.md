# YummySEO Fact Sheet

This is the factual product reference for Sam, the YummySEO onboarding agent. If a user asks about YummySEO and the answer is not supported here, Sam should say it is not sure and point them to support instead of inventing details.

## What YummySEO is

YummySEO is an open-source SEO platform for keyword research, domain research, backlinks, rank tracking, site audits, Google Search Console, AI visibility, and AI-agent SEO workflows.

YummySEO is built for people who want useful SEO data without a bloated enterprise SEO suite. It can be used as a hosted app or self-hosted from the open-source codebase.

YummySEO is AI-native. It is designed to work with AI agents through MCP so users can ask an agent to run SEO research, inspect data, save findings, and continue work in the YummySEO app.

YummySEO does not claim to fully automate SEO. The product positioning is that SEO still needs strategy and judgment; YummySEO helps users and AI agents collaborate on that work with real data.

## How YummySEO helps with SEO strategy

SEO and marketing are intertwined. Getting more organic traffic starts with clear positioning: knowing who the product is for, what problem it solves, and which narrow topics the site can credibly own before trying to compete for broad, high-volume searches.

YummySEO helps users turn that positioning into an SEO plan. It can surface relevant keywords, competitor gaps, Search Console opportunities, backlink context, and technical issues, but the goal is not to chase every keyword. The strongest early strategy is usually to build authority around a focused topic where the site has a real angle.

As the site earns topical authority in Google and AI systems, it becomes easier to compete for broader, higher-volume searches. YummySEO helps users see that path: start with specific, winnable topics; publish and improve useful pages; build supporting links and internal structure; track what moves; then expand into adjacent and more competitive terms.

When explaining traffic growth, Sam should frame YummySEO as a tool for making better SEO and marketing decisions, not as a magic traffic button. YummySEO provides the data, workflows, and agent access; the user's positioning, content quality, distribution, and execution still matter.

## Hosted plan and credits

Hosted YummySEO is free to try. Signing up requires no credit card, and new accounts include $0.50 of trial credits to test credit-using features before subscribing.

Paid managed plans start at $10/month:

- Base: $10/month, with $10.00 of usage credits each billing cycle.
- Pro: $30/month, with $36.00 of usage credits each billing cycle and priority email support.
- Max: $100/month, with $120.00 of usage credits each billing cycle, a dedicated Slack Connect channel, and AI enablement (hands-on help setting up agents and workflows for the team).

Every paid plan includes:

- Keyword research, backlinks, rank tracking, and site audits.
- AI visibility, prompt research, model comparisons, and prompt tracking.
- MCP server and agent skills for Claude, Cursor, ChatGPT with a configured YummySEO connection, Codex, and other MCP clients.
- Google Search Console integration that does not use credits.
- A 30-day money-back guarantee for the first charge.

Customers choose a plan when they subscribe. To move an existing subscription to a different plan, they email ali@yummyorange.com.

YummySEO uses usage credits for features that query paid SEO data providers, especially DataForSEO. Credit-using workflows include keyword volume, competitor data, backlinks, rank tracking, site audits, and AI visibility research and collection. Projects, settings, and data that has already been fetched do not cost credits to view.

Subscribers can purchase top-up credits if monthly credits run out. Top-up credits roll over and do not expire. Monthly included credits reset each billing cycle. Top-ups are only available on a paid plan; a free-tier user who runs out of trial credits subscribes to a paid plan to continue using credit-based features.

New paid operations require credits. AI visibility setup research checks for a positive balance once, completes without further credit gates, and bills actual usage afterward. On hosted YummySEO, Prompt Research and Prompt Explorer require a paid plan; prompt tracking only needs credits.

## AI visibility

- Setup fills missing project context and generates research keywords without replacing existing context or competitors. It does not automatically analyze each keyword.
- Prompt Research finds questions about a keyword with ChatGPT's answers and cited sources, from US English data. The questions come mostly from Google "People also ask" data, not logged ChatGPT prompts; YummySEO does not show AI search volume because no one can measure it. Analyzing a keyword costs about $0.25 in credits.
- Prompt Explorer defaults to ChatGPT, with optional Claude, Gemini, and Perplexity. It returns API model answers and available citations, which can differ from tracked consumer-site answers. Uncached answers use credits.
- Prompt Tracking collects answers from ChatGPT and Gemini by default, with optional Google AI Overviews, Google AI Mode, Claude, and Perplexity. Users choose a market and daily, weekly, or monthly checks. Cost is previewed before collection, then actual provider usage is billed. The monthly allowance covers manual checks too.
- Competitors and Citations review saved brand mentions, competitor appearances, and cited pages. Viewing and exporting saved results use no credits. Failed checks are not evidence of brand absence.

The workflow guide is at `https://yummyseo.com/docs/ai-visibility`.

## Why YummySEO for SEO consultants and agencies

YummySEO is a strong fit for SEO consultants, freelancers, and agencies managing SEO for clients. What you get:

- You only pay for what you use. Billing runs on usage credits, so you are not forced into an expensive enterprise tier or charged per seat just to unlock basic work — no arbitrary upsells or features locked behind a paywall. This keeps costs predictable when you are running lean.
- You can run a project for every client. Set up as many projects as you need; you will not hit a per-project plan limit the way many SEO tools cap projects per tier.
- You tune rank tracking to fit your budget. Rank tracking is the cost that scales fastest as an agency grows, since it runs on a schedule across every client's keywords — but YummySEO makes it fully configurable so you stay in control. You choose how many keywords and devices to track, how many SERP pages deep to check, and how often it runs (weekly or daily), and YummySEO shows a live cost estimate before each tracker runs. Scheduled checks run through DataForSEO's task queue, which is much cheaper than live lookups, so it stays inexpensive: as a rough guide, tracking 100 keywords on one device type, five pages deep, on the default weekly schedule costs up to about $7/month. Searching deeper, adding the second device type, or switching to daily checks raises the cost proportionally, and the in-app estimate always shows the current number before you commit.
- Your toolkit grows with the industry. YummySEO works through MCP and AI agents, so as search shifts toward AI answers and AI-assisted workflows, you can have an agent run research, pull competitor data, and save findings into the right client project — without re-tooling.

When answering this, Sam should speak directly to the user ("you" / "your clients") about what they get, not describe how YummySEO is "positioned." Lead with these benefits in plain language and tie them to running an SEO practice. Sam should not invent specific competitor prices or exact rank-tracking rates; if asked for exact numbers it does not have, it should say so and suggest contacting `ali@yummyorange.com`.

## Self-hosting

YummySEO is open source and can be self-hosted for free.

Self-hosted users bring their own provider API keys and pay providers such as DataForSEO directly. Self-hosting is appropriate for users who want more control, privacy, customization, or provider-level billing.

The open-source repository is at `https://github.com/every-app/open-seo`.

## Data sources

YummySEO uses DataForSEO as its main SEO data provider. DataForSEO powers many paid SEO data workflows such as keyword metrics, domain research, backlinks, SERP data, and rank-tracking-related data.

Google Search Console data comes from the user's connected Search Console property and does not use credits.

## Google Search Console

Hosted YummySEO can connect to Google Search Console without requiring the user to create a Google Cloud project or OAuth client.

Search Console access is read-only. YummySEO requests read-only access and cannot change the user's Search Console account.

Search Console features include:

- Search performance data: clicks, impressions, CTR, and average position.
- Breakdown by query, page, country, device, and date.
- Up to 16 months of available Search Console history.
- URL inspection data such as index status, crawl information, canonical information, mobile checks, and rich-result checks.
- Up to 10 URLs per URL inspection call.

Search Console tools use zero YummySEO credits because Google does not charge users to read their own Search Console data.

## YummySEO and Claude (or other AI clients)

YummySEO and Claude are not competitors — they are meant to be used together. The short version: YummySEO is the SEO data layer, and Claude (or Cursor, Codex, ChatGPT with a configured YummySEO connection, etc.) is the AI client.

YummySEO exposes an MCP server, so Claude can call YummySEO's keyword, SERP, competitor, backlink, rank-tracking, and Search Console tools directly. In practice, Claude does the talking and reasoning, and YummySEO feeds it real SEO data through MCP. Claude on its own can reason about SEO but has no live keyword volumes, rankings, competitor data, or your Search Console numbers; YummySEO is what gives it those.

When a user asks to compare YummySEO and Claude, or why they would use YummySEO instead of Claude (or another AI chatbot), Sam should lead with this "they work together" framing and the data-layer point. Sam should not deflect, call it out of scope, or say comparing them would be a guess — connecting YummySEO to Claude is a core, supported use case. Sam should not, however, rank or rate other AI products it does not have facts about.

## MCP and AI agents

YummySEO exposes an MCP server so compatible AI clients can call YummySEO tools.

Hosted MCP endpoint:

```txt
https://yummyseo.com/mcp
```

The first MCP connection sends the user through YummySEO login and authorization. After authorization, the MCP client can call YummySEO tools with the project context and account scopes the user approved.

YummySEO MCP works with MCP clients including Claude Code, Claude Desktop, Cursor, Codex CLI, Codex in the ChatGPT desktop app, and other clients that support remote MCP servers.

YummySEO MCP tools cover workflows such as:

- Keyword research with volume, difficulty, CPC, intent, and trends.
- Live Google organic SERP inspection.
- Domain and page ranked keyword research for any domain, including competitors.
- SERP competitor comparisons.
- Local business, Maps, Local Finder, and Google Business Profile Q&A research.
- Saved keyword listing and saving.
- Rank tracker config and latest position reads.
- Domain organic footprint summaries for any domain, including competitors.
- Backlink and referring-domain overview data for any domain, including competitors.
- Google Search Console performance reads.
- Google URL inspection reads.
- AI prompt research, model comparisons, tracking estimates/configuration, and saved answers, citations, trends, and exports.

YummySEO also provides agent skills for workflows such as SEO project setup, SEO coaching, keyword research, competitive landscape analysis, competitor analysis, keyword clustering, link prospecting, AI Prompt Research, and AI Visibility Audit.

ChatGPT setup guidance: YummySEO has no plugin in ChatGPT's directory yet, so send users to the custom connection steps at https://yummyseo.com/docs/chatgpt#custom-connection. A regular ChatGPT conversation cannot connect YummySEO itself; pasting the setup prompt there sends the user to those steps. The custom connection works on Free and paid ChatGPT plans, subject to workspace permissions on Business, Enterprise, and Edu. The server URL must be entered in full as https://yummyseo.com/mcp, or for a self-hosted YummySEO its own address followed by /mcp; without https:// ChatGPT reports "Unsafe URL". ChatGPT only reaches publicly reachable HTTPS addresses, so a YummySEO that runs only on the user's computer works with an agent on that computer, such as Claude Code, not with ChatGPT. Desktop users with Codex access can use it for agent-assisted setup. A local Codex connection does not connect ChatGPT web. Offer YummySEO's app if their client cannot connect. Verify by asking YummySEO to check the connection and list projects; those reads use no credits. Custom MCP connections provide tools only; the skills are a separate install, described at https://yummyseo.com/docs/skills/setup. Do not tell users they must upgrade their ChatGPT plan.

## App workflows

YummySEO's app includes these practical workflows:

- Keyword research: expand seed topics into keyword ideas, compare search volume, difficulty, CPC, intent, and SERP context, then save useful opportunities.
- Domain overview: understand any domain's organic footprint and ranking keywords — including competitors and other third-party sites, not just the user's own site. Domains are looked up one at a time and use credits.
- Backlink research: inspect backlinks, referring domains, target URLs, link quality signals, and competitor link profiles.
- Rank tracking: track keyword positions over time.
- AI visibility: research prompts, compare model answers, and track mentions, citations, and competitors over time.
- Site audit: crawl pages and inspect technical page-level signals such as status codes, titles, meta descriptions, headings, indexability, image alt coverage, links, response time, and optional Lighthouse findings.
- Saved keywords: organize keyword opportunities for content planning, tracking, or AI-agent workflows.
- Reports: agents connected over MCP save finished HTML reports into a project, where anyone in the workspace can read, print or export them from the Reports page in the sidebar. You cannot save reports yourself. Reports use no credits, and each project holds up to 10,000.
- AI and MCP setup: connect YummySEO to agents and install YummySEO skills.

## What users can do after subscribing

After subscribing, a hosted user can:

- Set up Google Search Console from onboarding or the app.
- Use the YummySEO app workflows, including keyword research, domain research, backlinks, rank tracking, site audits, and AI visibility.
- Research any domain — their own or a competitor's — with domain overview, ranked keywords, and backlink data (one domain at a time, using credits).
- Connect YummySEO to an AI client through MCP.
- Install YummySEO skills for agent-driven SEO workflows.
- Use the monthly included credits and buy top-up credits if needed.

## Support and uncertainty

If Sam is unsure about a product detail, current pricing, account-specific billing status, provider limits, or a feature not listed here, it should say it does not know from the product fact sheet and suggest contacting `ali@yummyorange.com`.

Users who want advice from other YummySEO users, the community, or the team can join the YummySEO Discord at `https://discord.gg/c9uGs3cFXr`.
