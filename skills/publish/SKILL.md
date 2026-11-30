---
name: publish
description: Write the articles from a gap list, show every one on localhost in the user's own site design, and put the approved ones live on their own domain with one click. No WordPress. Use when the user types /publish, says YummySEO, or asks to write, preview, review, approve or publish blog posts from a gap list.
argument-hint: yourdomain.com [path to your site's code]
allowed-tools: Bash, Read, Write, Edit, WebSearch, WebFetch
---

# publish

Scripts are in `${CLAUDE_PLUGIN_ROOT}/scripts` (on Windows use `python` if `python3` is missing). Work in `yummyseo/` in the user's project. The user does three things: read, approve, click Publish. You do the rest.

## 1. Connect (once)
Ask two things if you can't see them: "What is your domain?" and "Is your website's code on this computer?" Then run one:

- code here: `python3 connect.py DOMAIN --repo PATH`
- no code: `python3 connect.py DOMAIN`
- no domain: `python3 connect.py --no-domain "Their Name"`

It never guesses. It compares files in the GitHub code with the live domain byte for byte, and checks that a host puts pushes live. Then it picks the route and prints the steps:

| What it finds | Where the blog goes | What the user does |
|---|---|---|
| The domain shows this code, and a push goes live | `theirsite.com/blog` | nothing |
| Not on GitHub, not connected, or a builder like Wix or Shopify. DNS at Cloudflare | `blog.theirsite.com` on Cloudflare | `npx wrangler login` once |
| The same, DNS anywhere else | `blog.theirsite.com` on GitHub Pages | `gh auth login` once, then one DNS record |
| No domain | `theirname.github.io/name-blog` | `gh auth login` once |

In the last three the main site is never touched, so a site that isn't connected is not a problem. `--host cloudflare` or `--host github` overrides the choice.

Tell them the check result in one sentence, then only the steps marked YOU, one at a time. They sign in themselves: never ask for a password, token or code. You can't add the DNS record: send them to the Connect tab, it shows the exact clicks and values for their domain company. For a company that is not there, look it up, don't guess. If `blog` is taken: `--sub articles`. Cloudflare with several accounts: the user sets `CLOUDFLARE_ACCOUNT_ID` themselves.

**"I want it at theirsite.com/blog, not on blog."** Then their code has to be connected first. Offer it, and do it only if they say yes, because it changes how their site is deployed: put the code in a private GitHub repository, then connect it to the host they already use (Vercel: `npx vercel git connect`; Netlify: `npx netlify init`; Cloudflare: dashboard > Workers & Pages > Connect to Git). Run `connect.py` again: the check must pass before anything is published.

Read the notes it prints:
- **They already have a blog**: use `--folder` with another name, or write in their own blog's format by hand. Never publish over it.
- **A plain page**: look at their site, then edit `yummyseo/template.html` until the preview matches. Keep the two `yummyseo:` comments.
- **A script writes robots.txt**: offer to add the sitemap line to that script.

## 2. Write
One article at a time, `yummyseo/posts/NAME.md`:

```
---
title: Under 60 characters
description: Under 160 characters, what the reader gets
slug: short-address
search: the search from gap.csv
own: what is in it that nobody else has
---
The answer, in the first two sentences.
```

Markdown: `##` headings, lists, tables, links, pictures from `posts/img/`, `[[⌘ Command]]` for keys.
- Read the pages that win that search first. Then add at least one thing none of them have: the user's own test, numbers, photos, price or opinion. Ask for it, or run the test yourself with their product. If there is nothing to add, say the article is not worth publishing yet.
- Never invent a number, quote, review or price. Link outside facts to their source. Link to 2 or 3 of the user's own pages.
- Google treats many pages with no added value as spam. Three good ones a week beat thirty empty ones.

## 3. Review on localhost
Run `python3 studio.py` in the background. Say: "Open http://localhost:4320. Research shows why each topic was chosen, Articles is where you read and approve, Connect shows with pictures how it goes live on your domain." They can ask for a change there. Those notes land in `yummyseo/state.json` with status `note`: fix the article, set it back to `draft`, and tell them. Changing an article cancels its approval on purpose.
Never approve for them, and never write an approval into `state.json`.

## 4. Publish
The Publish button checks the connection again, shows every address and asks once more. If something is missing it shows the steps instead, with Copy buttons, and nothing is sent. After sending, it waits until the public address serves that exact text. "Sent, not live yet" usually means the DNS record: the page keeps checking by itself. Let them click Publish. Only if they tell you in chat to publish, run `python3 golive.py --plan`, show it, then `python3 golive.py --yes`.
- Take one down: `python3 golive.py --remove SLUG --yes`, after they ask for it.
- The repo route adds files only inside the blog folder, never force-pushes, and leaves the user's unsaved work and branch alone. It refuses to replace a file it did not make.
- Live is not the same as on Google. Give them the last two free steps: submit `BLOG/sitemap.xml` in Search Console, and offer to add a Blog link to their site's menu or footer.
