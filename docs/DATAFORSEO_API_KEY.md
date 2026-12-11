# DataForSEO API Key Setup

YummySEO uses [DataForSEO](https://dataforseo.com/) to fetch SEO data for Keyword Research, Domain Overview, Backlinks, Rank Tracking, Local SEO, the AI visibility pages and the Lighthouse checks in Site Audit. Everything else works without it. DataForSEO is a pay-as-you-go third-party service unaffiliated with YummySEO.

New DataForSEO accounts include $1 of free credit to test with, and the minimum top-up is $50.

## Get your API login and API password

1. Go to [DataForSEO API Access](https://app.dataforseo.com/api-access) (create an account if you don't have one). Finish any verification DataForSEO asks for: it refuses API requests from an account that isn't verified.
2. Copy the **API login** and the **API password**. The API password isn't the password you sign in with. DataForSEO shows it for the first 24 hours after you sign up; after that, click **Send by e-mail** to get it. The API login is a code DataForSEO made for you, or your email address on older accounts.

## Add them in YummySEO

The workspace owner adds the key in the app, once per workspace:

1. Open **Settings → SEO data**.
2. Under **Use your own DataForSEO key**, paste the API login into **API login** and the API password into **API password**.
3. Click **Save key**.

YummySEO checks the key with DataForSEO before saving it, and stores it encrypted. **Source** then says **Your DataForSEO account**, with your API login and the account's balance, and the pages that need DataForSEO unlock for everyone in the workspace. To change the key later, use **Replace key** in the same place. **Remove key** goes back to this server's own key, or locks those pages if it has none.

If YummySEO says **DataForSEO didn't accept this login and password**, copy both again from API Access, using the API password rather than your sign-in password, and check that your DataForSEO account is verified.

### Let a self-hosted YummySEO store keys

If **SEO data** says **This server can't store keys yet**, whoever runs YummySEO sets `DATAFORSEO_KEYS_SECRET` to at least 32 random characters, for example the output of `openssl rand -hex 32`. YummySEO encrypts the saved keys with it.

- **Docker self-hosting:** nothing to add. YummySEO creates the secret the first time it starts and keeps it.
- **Cloudflare self-hosting:** in `.env.selfhost`, then run `pnpm deploy:selfhost --yes`. Legacy button/Wrangler deployments: run `npx wrangler secret put DATAFORSEO_KEYS_SECRET`, then again with `--name open-seo-audit` for the site-audit Worker.
- **Local development:** in `.env.local`, then restart `pnpm dev`.

Keep the value once it's set. If it changes, YummySEO can't read the keys saved with it, and each workspace has to save its key again.

## One key for the whole server

A self-hosted YummySEO can instead give every workspace the same DataForSEO account. Set `DATAFORSEO_API_KEY` to the base64 of your API login and API password in the format `login:password`. The API Access page shows this value as the credential labelled "Base64". A workspace that saves its own key under **Settings → SEO data** uses that key instead.

Set `DATAFORSEO_API_KEY`:

- **Docker self-hosting:** in `deploy/standalone/.env` (see [`SELF_HOSTING_DOCKER.md`](./SELF_HOSTING_DOCKER.md)), or `.env` for the [older single-container image](./SELF_HOSTING_DOCKER_LEGACY.md).
- **Cloudflare self-hosting:** in `.env.selfhost` (see [`SELF_HOSTING_CLOUDFLARE.md`](./SELF_HOSTING_CLOUDFLARE.md)). Legacy button/Wrangler deployments: as a Worker secret in the dashboard under `Settings` -> `Variables & Secrets`.
- **Local development:** in `.env.local` (see [`LOCAL_DEVELOPMENT.md`](./LOCAL_DEVELOPMENT.md)).

## No DataForSEO account? Use treg

[treg](https://treg.to) is a third-party reseller, unaffiliated with YummySEO. It sells DataForSEO calls one at a time from a prepaid balance, at DataForSEO's own rates, so you can skip the DataForSEO signup and its $50 minimum top-up. New treg accounts include $1 of free credit.

1. Create a team at [treg.to](https://treg.to) and copy its API token.
2. Set it as `TREG_API_TOKEN` instead of `DATAFORSEO_API_KEY`: in `deploy/standalone/.env` for Docker self-hosting, `.env.selfhost` for Cloudflare self-hosting, or `.env.local` for local development. On an Every App gateway, an owner or admin runs `pnpm everyapp secret set TREG_API_TOKEN` (Gateway 0.4.2 or later).

When both are set, YummySEO uses `DATAFORSEO_API_KEY`.

treg suits trying YummySEO and light use. Before you rely on it, know that:

- treg relays only the DataForSEO endpoints in its catalog. As of November 2026 that covers every endpoint YummySEO calls, but a feature added to YummySEO later may need `DATAFORSEO_API_KEY` until treg lists its endpoint.
- Your calls run on treg's DataForSEO account, which its other customers share, and treg publishes no request limits. Large rank trackers (thousands of keywords) are sized for a DataForSEO account of your own and are untested through treg.
- Rank tracking cannot check a custom location name when you save a tracker, because that check uses DataForSEO's free sandbox. A name Google does not recognise shows up as failed checks instead.
- When the balance runs out, SEO data requests fail until you top up. The server log says so in a `treg.refused` line.
