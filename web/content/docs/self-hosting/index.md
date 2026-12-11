---
title: "Self-Hosting YummySEO"
description: "Run YummySEO yourself with Docker or Cloudflare, bring your own DataForSEO API key, and pay only for what you use."
---

YummySEO is free and open source. Self-hosting means the app costs $0. You bring your own DataForSEO API key and pay DataForSEO directly for API usage.

There are two self-hosting paths. Both use email and password accounts: the first visitor creates the admin account and teammates join from invitation links.

- **[Docker](/docs/self-hosting/docker)**, on your own server or computer. A prebuilt image that is ready in seconds, and works with Compose-based platforms such as Coolify, Portainer and Dokploy.
- **[Cloudflare](/docs/self-hosting/cloudflare)**, with no server to run. One deploy command puts YummySEO on your own Cloudflare account, with automatic database backups, and it works on Cloudflare's free plan.

YummySEO also runs on [EveryApp](https://everyapp.com/docs/apps/openseo), which installs it on your own Cloudflare account with sign-in, team access and your DataForSEO key handled for you. To move an install you already run, open Settings and click Move to Every App: it copies your projects, history, reports and SAM chats there.

For security-conscious setups, you can replace the accounts with your own network controls: Cloudflare Access in front of the Cloudflare deploy, or Docker without sign-in behind Tailscale or a private network.

## DataForSEO API key setup

YummySEO uses [DataForSEO](https://dataforseo.com/) to fetch SEO data. DataForSEO is a paid third-party service unaffiliated with YummySEO. You need an API key to connect YummySEO to it.

1. Go to [DataForSEO API Access](https://app.dataforseo.com/api-access).
2. Copy the API credential labelled "Base64" from the API Access page.
3. Set this as `DATAFORSEO_API_KEY` in your environment:
   - Docker: `deploy/standalone/.env`
   - Cloudflare: `.env.selfhost`
   - Local development: `.env.local`

Or leave it unset and let each workspace's owner add their own API login and API password under **Settings → SEO data**. The server needs `DATAFORSEO_KEYS_SECRET` to store those keys: Docker creates it by itself; on Cloudflare and in local development, set it to at least 32 random characters, such as the output of `openssl rand -hex 32`.

New DataForSEO accounts include $1 of free credit to test with, and the minimum top-up is $50. See [pricing](/pricing) for cost estimates. Self-hosted costs run slightly lower, since the hosted service adds a 28% fee on DataForSEO requests.

## Optional features

### Google Search Console

Search Console is optional and works in self-hosted deployments using your own Google OAuth client. It takes about 10 minutes of one-time setup. See the [Google Search Console guide on GitHub](https://github.com/every-app/open-seo/blob/main/docs/SELF_HOSTING_GOOGLE_SEARCH_CONSOLE.md).

### Google Analytics

Google Analytics is optional too and uses your own Google OAuth client. See the [Google Analytics guide on GitHub](https://github.com/every-app/open-seo/blob/main/docs/SELF_HOSTING_GOOGLE_ANALYTICS.md).
