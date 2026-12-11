# YummySEO

**See what your customers search that your competitor has a page for and you don't. Write those pages with Claude. Put them on your own website. Free.**

You built a site and nobody finds it. Normally you guess what to write, pay an agency, or pay a monthly tool. YummySEO does the work inside Claude Code:

1. **Research.** Give it a competitor. It shows the searches they cover and you don't, as charts, with proof.
2. **Fix.** Every SEO and AI-search problem it finds comes with a solution. You approve, Claude does it.
3. **Write.** Claude writes the missing pages in your site's design, with your own facts and tests.
4. **Publish.** You approve, press one button, and they go live on your domain, or on a free address if you don't have one.
5. **Get linked.** It counts the links you have, adds more from places you own with one press, and writes the messages for the rest. You see every link first.
6. **Get named by AI.** It shows how AI picks, which pages it reads, and what you are missing.
7. **See what happened.** Drop in a free Search Console export and see clicks, places, and the day each article went live.

Your files stay on your computer. No subscription, no server.

![Overview](docs/img/overview.png)

**[The visual guide: every step with pictures](docs/GUIDE.md)** for Vercel, Netlify, Cloudflare, GoDaddy, Namecheap, Squarespace, Wix, Shopify, any other domain, or no domain.

## Install

In Claude Code (terminal or the desktop app's Code tab):

```
/plugin install yummyseo --marketplace furqan4545/yummyseo
```

Needs Claude Code 2.1.275+ and Python 3.9+. No API key. Claude Code itself needs a paid Claude plan or a Console account.

## The five commands

| Command | What it does |
|---|---|
| `/yummyseo:spy competitor.com yoursite.com` | Reads their pages, checks what people type into Google, finds the searches you miss, checks who AI answers name. You see it all on a local page |
| `/yummyseo:fix` | Does the fixes you approved, shows the change, proves each one |
| `/yummyseo:publish yoursite.com` | Writes the articles, shows them in your own site's design, and puts the ones you approve live on your domain |
| `/yummyseo:links yoursite.com "Your Name"` | Finds pages that could link to you, checks each one, writes the message. Later it checks which ones did |
| `/yummyseo:gov "your industry" "your state"` | Finds dead links on government pages, writes the replacement page and the email, and walks you through SAM.gov |

## One page for all of it

Open `http://localhost:4320`. Only your computer can open it.

Every page says what it is, shows it with your own numbers, and ends in three drawings: the problem, how it gets fixed, your step.

**Searches.** What people type, and who has a page for it.

![Searches](docs/img/searches-1.png)

**Google.** Who is on the list for each search, and whether Google can read your pages.

![Google](docs/img/google-1.png)

**AI answers.** How AI picks, which pages it reads, and everything it needs to name you, with a button each.

![AI answers](docs/img/ai-1.png)

**Fixes.** Each problem in plain words, with a before and after, and your yes.

![One fix](docs/img/fixes-2-one.png)

**Articles.** Press Write More and choose how many. Read each one, approve it, skip it, or ask for a change. Nothing goes live without your approval of that exact text.

![Articles](docs/img/articles-1-read.png)

**Backlinks.** What a link is, who links to you, and the buttons on the way to 50. First your own GitHub, websites and profiles, where nobody has to say yes. Other people come last. Your number depends on what you own.

![Backlinks](docs/img/links-1.png)

**Progress.** Your real clicks and places from Search Console, read on your computer.

**Go live.** How it goes live for your setup, with pictures.

![Which setup am I](docs/img/setup-0-which-one.png)

| You have | Your blog | Your part |
|---|---|---|
| Code on GitHub with Vercel, Netlify, Cloudflare or GitHub Pages | `yoursite.com/blog` | Nothing |
| A domain at Cloudflare | `blog.yoursite.com` | Sign in to Cloudflare once |
| A domain anywhere else | `blog.yoursite.com` | Sign in to GitHub once, add one DNS record |
| No domain | `your-name.github.io/my-blog` | Sign in to GitHub once |

It proves that your GitHub code is what your domain shows before it sends anything. If not, the blog gets its own address and your main site is not touched.

## What it does not do

- Promise a ranking. Google decides, and it can take weeks.
- Invent search volumes. Bring a free Google Keyword Planner export for exact numbers.
- Give a GEO score. No one outside the AI companies knows how answers are picked.
- Promise a .gov link. A person has to say yes.
- Schedule posts. Everything you approved goes live together, when you press the button.
- Swap, buy or fake backlinks. It only uses places you own, or asks people.
- Promise that an AI will name you. It puts you on the pages AI reads.
- Read sites that forbid it. It follows robots.txt, and Claude checks the terms first.

GitHub Pages is free for a blog, but GitHub does not allow it for running an online shop.

## Licence

MIT.
