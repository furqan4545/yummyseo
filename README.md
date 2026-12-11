# YummySEO

**A free SEO site audit with AI analysis. Type your website, see every problem on every page, then let your own AI fix it.**

[yummyseo.com](https://yummyseo.com) · [Blog](https://yummyseo.com/blog) · [Claude Code plugin](./plugin) · [Step-by-step guide](https://yummyseo.com/blog/free-seo-audit-guide)

![Type your site, watch it check every page, get the results](src/public/img/fsa-crawl.gif)

## How it works

1. **Start the audit.** Go to [yummyseo.com](https://yummyseo.com), type your website and press **Start free audit**. No account and no email. A free audit checks up to 100 pages.
2. **Watch it check every page.** It finds your pages, crawls them one by one live, and builds the report. You can close the tab; the audit keeps running.
3. **Read your results.** Pages checked, pages with issues and average response time, then every problem, worst first. Each issue says why it matters, how to fix it and which pages have it.
4. **Open the AI report.** Every audit gets a free AI check of 5 pages. The AI reads each page like a strict editor, quotes the exact words that need work, and writes the fix: a new title, a new description.
5. **Copy it into your AI.** One click on **Copy for your AI agent** copies the whole report as one prompt. Paste it into Claude Code, Cursor, Claude or ChatGPT, and your AI makes the changes in your site.
6. **Run it again.** When your fixes are live, press **Run again** to see what's left.

| The problem and the fix | Claude Code fixing the site from the report |
|---|---|
| ![The AI report: the problem in red, the fix in green](src/public/img/fsa-fix-900.webp) | ![A real Claude Code session: the old title out, the new title in](src/public/img/fsa-claude.gif) |

Real run on [yummyorange.com](https://yummyorange.com): 66 pages checked in 1 minute 15 seconds, 4 with issues. The AI flagged the /about title, "Brand name repeated twice in the title tag", and wrote the fix, "About YummyOrange and how our Mac guides are made" (49 of 60 characters). Claude Code read the copied report and changed 9 files.

## What it checks

33 checks on every page, in three levels:

- **Serious:** crawler blocked, server errors (5xx), broken internal links, missing title tag.
- **Warnings:** pages returning errors (4xx); duplicate titles, descriptions or content; missing meta description; missing H1 or more than one; redirect chains and loops; conflicting canonical signals; thin content; images with no alt text; orphan pages and pages with no outgoing links; content that may need JavaScript; rate limited (429).
- **Notices:** title or meta description too long or too short, heading levels that skip, slow server response, pages set to noindex, pages canonicalized to another URL, pages buried deep in the site.

A crawler that can't read a page can't use it, whether it's Google or an AI search tool. So the blocked-crawler, JavaScript-only and thin-content checks matter for AI answers too.

## The AI analysis

- **What it judges on each page:** the title, the description, the headings, the wording, the call to action and the links. Each finding is marked Serious or To improve and quotes the real words on the page.
- **The AI report tab:** the verdict, the worst pages and a review of each page. **Download report** saves it as one HTML file with every chart, to keep or to send to a client.
- **Paid runs keep going** on the server if you close the tab, and you pay only for results that get saved.

### Free and paid

| | What you get |
|---|---|
| **Free, no account** | Audits of up to 100 pages, plus a free AI check of 5 pages on every audit |
| **Free Google sign-in** | 300 crawled pages a month, and your audits are kept |
| **AI page packs** | $1 for 300 AI pages, $3 for 1,000, $6 for 2,300. One payment, no subscription |

Each page the AI reads costs 1 AI page, so the AI on every page of a 66-page site costs about 22¢.

**Don't want to pay?** Press **Copy prompt for your own AI** and paste it into Claude or ChatGPT. Your own AI plan does the same analysis. The audit and the report are free and stay free. The in-app AI costs money because every page it reads costs us real money, and YummySEO is one person, not a big company.

## Take the results anywhere

- **Copy prompt:** for the whole audit, one issue, one page or the AI report.
- **Download report:** one self-contained HTML file.
- **Export:** CSV, Excel, Google Sheets or JSON.
- **MCP:** Claude can run and read audits by itself, with tools like `run_site_audit`, `get_audit_issues` and `get_audit_ai_review`.

YummySEO never asks for your WordPress, Webflow or Shopify login. It finds and explains the problems. Your own AI makes the changes.

## SEO guides from our blog

Tips you can follow today, each tested on a real site with screenshots and prompts to copy:

| Guide | The tip |
|---|---|
| [How to run a free SEO audit and let Claude fix it](https://yummyseo.com/blog/free-seo-audit-guide) | Audit every page free, read the problem and the fix, paste the report into Claude |
| [The Claude SEO guide: 8 steps to rank on Google](https://yummyseo.com/blog/claude-seo-guide) | Pull your real Google searches with Claude and map each one to the page that should rank for it |
| [The claude-blog guide: fix a page nobody clicks](https://yummyseo.com/blog/claude-blog-guide) | A page Google showed 131 times got 0 clicks; claude-blog graded it 64 and rewrote it to 92 |
| [Find what people ask Google, then write it with Claude](https://yummyseo.com/blog/search-console-questions) | One regex in Search Console shows the questions people ask; answer them on your site |
| [Get a month of blog ideas from Search Console in 2 minutes](https://yummyseo.com/blog/search-console-content-ideas) | Group the questions by topic, then publish one checked post a day |
| [Make your AI blog posts sound human with 2 Claude skills](https://yummyseo.com/blog/make-ai-writing-sound-human) | Two free skills take out the patterns that make AI writing obvious |
| [The sneaky way to get clicks from Google](https://yummyseo.com/blog/get-clicks-from-google) | 161 people saw a page and nobody clicked; one missing word, fixed in 5 steps |
| [Dangerous way of getting ranked high on Google](https://yummyseo.com/blog/get-on-google-faster) | 5 big sites that get your pages found fast, with one real example each |

## The Claude Code plugin

YummySEO is also a free, open-source Claude Code plugin, in [`plugin/`](./plugin). Install it to automate your SEO inside Claude Code:

```
/plugin install yummyseo --marketplace furqan4545/yummyseo
```

It needs Claude Code 2.1.275+ and Python 3.9+, and no API key. Your files stay on your computer: no subscription, no server.

| Command | What it does |
|---|---|
| `/yummyseo:spy competitor.com yoursite.com` | Finds the searches your competitor has a page for and you don't, and who AI answers name. You see it all on a local page |
| `/yummyseo:fix` | Does the fixes you approved, shows each change and proves it |
| `/yummyseo:publish yoursite.com` | Writes the missing articles in your site's own design and puts the ones you approve live on your domain |
| `/yummyseo:links yoursite.com "Your Name"` | Finds pages that could link to you and writes the message. Later it checks which ones did |
| `/yummyseo:gov "your industry" "your state"` | Finds dead links on government pages and writes the replacement page and the email |

Everything about the plugin, with pictures for every host: [`plugin/README.md`](./plugin/README.md) and [the visual guide](./plugin/docs/GUIDE.md).

## Run YummySEO yourself

The app is TanStack Start and React on Cloudflare Workers, with D1 and Drizzle.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm run db:migrate:local
cp .env.example .env.local   # then set AUTH_MODE=local_noauth
pnpm dev                      # http://localhost:3001
```

Data features need a DataForSEO API key in `.env.local` ([how to get one](./docs/DATAFORSEO_API_KEY.md)). More in [`docs/LOCAL_DEVELOPMENT.md`](./docs/LOCAL_DEVELOPMENT.md), [self-hosting on Cloudflare](./docs/SELF_HOSTING_CLOUDFLARE.md) and [with Docker](./docs/SELF_HOSTING_DOCKER.md).

### What's where

| Folder | What's in it |
|---|---|
| `src/` | The app: routes, server, audit crawler, AI report |
| `src/public/` | yummyseo.com's static pages, including the [blog](./src/public/blog) |
| `plugin/` | The Claude Code plugin |
| `docs/` | Setup and self-hosting guides |
| `drizzle/` | Database migrations |

## Built on OpenSEO

YummySEO is a fork of [OpenSEO](https://github.com/every-app/open-seo) (MIT licence, copyright Ben Senescu), forked at v0.1.34. How the fork is kept up to date is in [`docs/maintainers/yummyseo-fork.md`](./docs/maintainers/yummyseo-fork.md), and OpenSEO's original README is in [`docs/maintainers/UPSTREAM-README.md`](./docs/maintainers/UPSTREAM-README.md).

## Licence and help

MIT. The app's licence is in [`LICENSE`](./LICENSE) and the plugin's in [`plugin/LICENSE`](./plugin/LICENSE).

Questions or bugs: [open an issue](https://github.com/furqan4545/yummyseo/issues) or email [ali@yummyorange.com](mailto:ali@yummyorange.com).
