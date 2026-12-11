# YummySEO: the visual guide

Every step, with pictures. Every page inside the tool explains itself the same way: what it is, the problem, how it gets fixed, your step.

1. [Install](#1-install)
2. [Where you stand](#2-where-you-stand)
   - [Overview](#overview) · [Searches](#searches) · [Google](#google) · [AI answers](#ai-answers)
3. [What you do](#3-what-you-do)
   - [Fixes](#fixes) · [Articles](#articles) · [Backlinks](#backlinks) · [Progress](#progress)
4. [Go live: which setup am I?](#4-which-setup-am-i)
   - [A. GitHub and a host (Vercel, Netlify, Cloudflare)](#a-github-and-a-host)
   - [B. Domain at Cloudflare](#b-domain-at-cloudflare)
   - [C. Domain anywhere else (GoDaddy, Namecheap, Squarespace, Wix, Shopify...)](#c-domain-anywhere-else)
   - [D. No domain](#d-no-domain)
5. [Publish](#5-publish)
6. [Get on Google](#6-get-on-google)
7. [If something goes wrong](#7-if-something-goes-wrong)

The pictures of domain companies are drawings with the real button names, checked on each company's own help page on 30 November 2026. Your screen may look a little different. Account and project names in the pictures are placeholders.

---

## 1. Install

You need [Claude Code](https://code.claude.com) (terminal, or the Code tab of the desktop app) and Python 3.9 or newer. In Claude Code type:

```
/plugin install yummyseo --marketplace furqan4545/yummyseo
```

Then open the folder of your website (or any empty folder) and type:

```
/yummyseo:spy competitor.com yoursite.com
```

When it is done, open **http://localhost:4320**. It runs on your computer only. No one else can open it.

---

## 2. Where you stand

### Overview

One piece of the orange is one search. Filled: you have a page. Below it, the two ways people find you, with your number at each step.

![Overview](img/overview.png)

### Searches

**A search is what someone types into Google.** The site with a page about it can get the visit.

![Searches](img/searches-1.png)

Press a search to see how people type it, your competitor's page and yours. **Write This Article** starts Claude on it.

![Every search, one by one](img/searches-2.png)

### Google

**SEO is getting your page onto Google's list.**

![Google](img/google-1.png)

Who is on the list for each search, and your article for it:

![Who is on the list](img/google-2-who.png)

**Can Google read your pages?** Eight parts of a page, numbered. Press **Fix** next to a problem.

![Can Google read your pages](img/google-3-read.png)

The lists come from Claude's web search, not from Google itself. Each one links to the real Google so you can look.

### AI answers

**GEO is getting AI to say your name.**

![AI answers](img/ai-1.png)

How AI picks, with real questions. Press **After your steps** to see what becomes possible.

![How AI picks an app](img/ai-2-how.png)

Everything AI needs, what you have now, and a button for each:

![Everything AI needs](img/ai-3-needs.png)

Nobody can promise what an AI says, and there is no GEO score. Open **Where the numbers come from** at the bottom to see every source.

---

## 3. What you do

Buttons that say Claude will do something work while Claude is listening. If it is not, the page shows one sentence to copy into Claude.

### Fixes

**A fix is a small change so Google and AI find you.** SEO fixes are for Google's list, GEO fixes are for AI's answer.

![What is a fix](img/fixes-1-what.png)

Open one: what it is, the problem, how it gets fixed, your step. Press **Approve** or **Skip**. You can undo.

![One fix](img/fixes-2-one.png)

GEO fixes work the same way.

![A GEO fix](img/fixes-3-geo.png)

When you have approved some, tell Claude **Do the approved fixes**. It does only those, shows you the change, and puts it online only after you say yes.

![Approved](img/fixes-4-approved.png)

### Articles

**An article is one page that answers one search.** One small page in the picture is one article. Press it to read it.

![What is an article](img/articles-0-what.png)

Press **Write More** and choose how many. Every article gets something only you have, like a real test.

![Write more](img/articles-4-more.png)

Read it in your own site's design.

![Read an article](img/articles-1-read.png)

Press **Phone** to see it on a phone.

![Phone](img/articles-2-phone.png)

Press **Ask for Change** to send a note to Claude, **Skip** to leave one out, **Approve** when it is good. Tick **Use this for every article** to make your note a rule. Approval is for that exact text: if the article changes, you approve it again.

![Ask for a change](img/articles-3-change.png)

### Backlinks

**A backlink is a link to you on someone else's page.** It counts the ones you have and shows the way to 50.

![Backlinks](img/links-1.png)

First the places you own, where nobody has to say yes. Other people come last.

![The way to 50](img/links-2-way.png)

You see every place before anything is added, and **Take Out** removes the lines again.

![You see it first](img/links-3-you-see-it-first.png)

Links from one website count less than links from many, and GitHub marks its links nofollow. Your number depends on what you own.

### Progress

**Progress is what Google counted.** Download one free file from Search Console and drop it on the page. It is read on your computer.

![Progress](img/progress-1.png)

---

## 4. Which setup am I?

Start at the top and stop at your first yes. Or ask Claude: "Where is my domain, and which setup am I?" It looks it up.

![Which setup am I](img/setup-0-which-one.png)

| Setup | Your blog | What you do |
|---|---|---|
| A. Code on GitHub, and a push puts it live | `yoursite.com/blog` | Nothing |
| B. Domain at Cloudflare | `blog.yoursite.com` | Sign in to Cloudflare once |
| C. Domain anywhere else | `blog.yoursite.com` | Sign in to GitHub once, add one DNS record |
| D. No domain | `your-name.github.io/my-blog` | Sign in to GitHub once |

In B, C and D your website is not touched.

### A. GitHub and a host

Claude compares your GitHub code with your live site, file by file. If they match and your host puts every push live, there is nothing to set up: the **Go live** page shows the way your articles go.

![Connected](img/setup-1-connected.png)

**Not connected, but you want `yoursite.com/blog`?** Connect your host first. This changes how your site goes online, so Claude asks before doing anything.

![Connect a host](img/setup-1b-connect-a-host.png)

### B. Domain at Cloudflare

![Cloudflare](img/setup-2-cloudflare.png)

### C. Domain anywhere else

Four steps. The only part that differs is where you add the record.

![Any domain](img/setup-3-any-domain.png)

**Find your company:** [GoDaddy](#godaddy) · [Namecheap](#namecheap) · [Squarespace](#squarespace) · [Hostinger](#hostinger) · [Porkbun](#porkbun) · [IONOS](#ionos) · [Vercel](#vercel) · [Netlify](#netlify) · [AWS Route 53](#aws-route-53) · [Wix](#wix) · [Shopify](#shopify) · [Cloudflare](#cloudflare) · [Another company](#another-company)

#### GoDaddy

**Domain Portfolio** → **Your domain** → **DNS** → **Add New Record** → **Type: CNAME**

![GoDaddy](img/dns-godaddy.png)

- GoDaddy may ask for a code by app or email before it saves. That is Domain Protection.
- [GoDaddy's own help page](https://www.godaddy.com/en/help/add-a-cname-record-19236)

#### Namecheap

**Domain List** → **Manage** → **Advanced DNS** → **Host Records: Add New Record** → **Type: CNAME Record**

![Namecheap](img/dns-namecheap.png)

- In Host type only blog. Namecheap adds the rest of your domain.
- If another record already has the Host blog, remove it first.
- [Namecheap's own help page](https://www.namecheap.com/support/knowledgebase/article.aspx/9646/2237/how-to-create-a-cname-record-for-your-domain/)

#### Squarespace

**Domains** → **Your domain** → **DNS** → **DNS Settings** → **Custom Records: Add record** → **Type: CNAME**

![Squarespace](img/dns-squarespace.png)

- Bought it at Google Domains? It moved here. Sign in with the same Google email.
- Squarespace may ask for your password again.
- [Squarespace's own help page](https://support.squarespace.com/hc/en-us/articles/360002101888)

#### Hostinger

**Domains** → **DNS** → **Your domain** → **DNS records** → **Type: CNAME**

![Hostinger](img/dns-hostinger.png)

- In Name type only blog. Hostinger adds the rest of your domain.
- [Hostinger's own help page](https://www.hostinger.com/support/4738777-how-to-manage-cname-records-at-hostinger/)

#### Porkbun

**Domain Management** → **DNS, under your domain** → **Manage DNS Records: Add Record** → **Type: CNAME**

![Porkbun](img/dns-porkbun.png)

- Error “a CNAME or ALIAS record with that host already exists”? Delete the old one, then try again.
- [Porkbun's own help page](https://kb.porkbun.com/article/231-how-to-add-dns-records-on-porkbun)

#### IONOS

**Domains & SSL** → **Actions, next to your domain** → **DNS** → **Add record** → **CNAME**

![IONOS](img/dns-ionos.png)

- No https:// and no dot at the end of the value.
- IONOS email stops working on blog.yoursite.com only. Your normal email is not affected.
- [IONOS's own help page](https://www.ionos.com/help/domains/configuring-cname-records-for-subdomains/configuring-a-cname-record-for-a-subdomain/)

#### Vercel

**Domains** → **Your domain** → **Advanced Settings** → **Enable Vercel DNS, if it asks**

![Vercel](img/dns-vercel.png)

- Only when your domain uses Vercel’s nameservers. If not, add the record at your domain company.
- One line does the same: vercel dns add yoursite.com blog CNAME your-github-name.github.io
- [Vercel's own help page](https://vercel.com/docs/domains/managing-dns-records)

#### Netlify

**Domains** → **Your domain** → **DNS records: Add new record** → **CNAME**

![Netlify](img/dns-netlify.png)

- Netlify does not edit records. To change one, add a new one and delete the old.
- [Netlify's own help page](https://docs.netlify.com/manage/domains/configure-domains/dns-records/)

#### AWS Route 53

**Hosted zones** → **Your domain** → **Create record** → **Record type: CNAME**

![AWS Route 53](img/dns-route53.png)

- [AWS Route 53's own help page](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-creating.html)

#### Wix

**Domains** → **Domain Actions, next to your domain** → **Manage DNS Records** → **CNAME (Aliases): + Add Record**

![Wix](img/dns-wix.png)

- If Wix says the host name is in use, remove the other record with that name.
- Leave Wix’s own records alone, or your site can go offline.
- [Wix's own help page](https://support.wix.com/en/article/connecting-a-subdomain-to-an-external-resource)

#### Shopify

**Settings** → **Domains** → **Your domain** → **Subdomains: Add subdomain “blog”, Save** → **DNS settings: Manage** → **blog: Actions, Edit**

![Shopify](img/dns-shopify.png)

- Make the subdomain first, then edit its record. A new custom CNAME can get “.email” added to its name.
- Never press Reset DNS settings. It deletes your subdomains.
- [Shopify's own help page](https://help.shopify.com/en/manual/domains/managing-domains/edit-dns-settings)

#### Cloudflare

**Your domain** → **DNS** → **Records** → **Add record** → **Type: CNAME**

![Cloudflare](img/dns-cloudflare.png)

- You normally don’t need this: with a domain at Cloudflare, Publish adds the record for you. Use it only if you chose GitHub Pages.
- [Cloudflare's own help page](https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/)

#### Another company

**Sign in** → **Your domain** → **DNS, sometimes called DNS records, Zone editor or Advanced DNS** → **Add record** → **Type: CNAME**

![Another company](img/dns-any.png)

- Type only blog in the name. If it insists on the full name, type blog.yoursite.com.
- Type the value without https:// and without a dot at the end.

### D. No domain

![No domain](img/setup-4-no-domain.png)

---

## 5. Publish

Press **Publish**. It checks the connection again, lists every address, and asks once more.

**Connected:**

![Publish, connected](img/publish-1-connected.png)

**Something is missing:** it shows the steps with Copy buttons, and nothing is sent.

![Sign in first](img/publish-2-sign-in-first.png)

**Domain at another company:** the DNS record is right there.

![Other domain](img/publish-3-other-domain.png)

**After publishing:** it keeps checking until the real page loads. Close it and come back any time.

![Sent, not live yet](img/publish-4-sent.png)

How long it took in our tests, from click to live: GitHub Pages without a domain 41 seconds, edits 30 seconds; Cloudflare edits 17 seconds. A new DNS record is often seen within the hour, sometimes it takes up to a day.

**Take one down:** tell Claude "Take down that article." It removes the page and checks that it is gone.

---

## 6. Get on Google

Live is not the same as on Google.

![Get on Google](img/after-google.png)

---

## 7. If something goes wrong

**It says “Sent, not live yet”**

Usually the DNS record is missing, has a typo, or is still spreading. Check the three values again. The page keeps checking by itself, so you can close it. It can take up to a day.

**It is live, but my own computer can’t open it**

Your computer remembers that the address did not exist. Everyone else can open it. It fixes itself in about 30 minutes, or clear that memory now. Mac first, Windows second:

```
sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder
```

```
ipconfig /flushdns
```

**My domain company says the record already exists**

Something already uses the name blog. If you don’t need it, delete it and add the new one. If you do need it, ask Claude to use another name, like articles.yoursite.com.

**I added the record, but nothing happens**

Your domain may be managed somewhere else. The record must be added where your nameservers are, not where you bought the domain. Ask Claude: “Where is my DNS?” It looks it up.

**The page opens, but there is no padlock**

GitHub makes the padlock after it finds your record. It says this can take up to a day. Nothing to do.

**Cloudflare shows an orange cloud**

Only matters if you chose GitHub Pages with a domain at Cloudflare. Switch that record to DNS only, the grey cloud.

**I published a mistake**

Tell Claude: “Take down that article.” It removes the page, the list entry and the sitemap entry, and checks that it is gone.

**I want to undo everything**

GitHub Pages: delete the blog repository on GitHub and the DNS record. Cloudflare: run the line below with your blog’s name; it removes the record too. Your main site was never touched.

```
npx wrangler delete --name yoursite-com-blog
```
