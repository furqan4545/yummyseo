# YummySEO

**See what your customers search that your competitor has a page for and you don't. Write those pages with Claude. Put them on your own website. Free.**

You built a site and nobody finds it. Normally you guess what to write, pay an agency, or pay a monthly tool. YummySEO does the work inside Claude Code:

1. **Research.** Give it a competitor. It shows the searches they cover and you don't, with proof for each one.
2. **Write.** Claude writes the missing pages in your site's design, with your own facts and tests.
3. **Publish.** You approve, press one button, and they go live on your domain, or on a free address if you don't have one.

Your files stay on your computer. No subscription, no server.

![Research](docs/img/research-1-answer.png)

**[The visual guide: every step with pictures](docs/GUIDE.md)** for Vercel, Netlify, Cloudflare, GoDaddy, Namecheap, Squarespace, Wix, Shopify, any other domain, or no domain.

## Install

In Claude Code (terminal or the desktop app's Code tab):

```
/plugin install yummyseo --marketplace furqan4545/yummyseo
```

Needs Claude Code 2.1.275+ and Python 3.9+. No API key. Claude Code itself needs a paid Claude plan or a Console account.

## The three commands

| Command | What it does |
|---|---|
| `/yummyseo:spy competitor.com yoursite.com` | Reads their pages, checks what people type into Google, finds the searches you miss, checks who AI answers name. You see it all on a local page |
| `/yummyseo:publish yoursite.com` | Writes the articles, shows them in your own site's design, and puts the ones you approve live on your domain |
| `/yummyseo:gov "your industry" "your state"` | Finds dead links on government pages, writes the replacement page and the email, and walks you through SAM.gov |

## Research, Articles, Connect

Open `http://localhost:4320`. Only your computer can open it.

**Research.** Competitors, real searches and questions, the gap, why each article was chosen, and AI answers (GEO). Nothing is estimated.

![Why these articles](docs/img/research-5-why.png)

**Articles.** Read each one, approve it, skip it, or ask for a change. Nothing goes live without your approval of that exact text.

![Articles](docs/img/articles-1-read.png)

**Connect.** How it goes live for your setup, with pictures.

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
- Schedule posts. It publishes when you press the button.
- Swap backlinks. Google lists excessive link exchanges as spam.
- Read sites that forbid it. It follows robots.txt, and Claude checks the terms first.

GitHub Pages is free for a blog, but GitHub does not allow it for running an online shop.

## Licence

MIT.
