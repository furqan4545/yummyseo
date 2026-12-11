import { env } from "cloudflare:workers";

/**
 * Pages a run fetches once the audit has met the platform's subrequest limit
 * (Workers Free allows a workflow run 50 fetches across all its steps); the
 * run then hands the rest of the crawl to a new one. The other ten are
 * headroom for the run's robots.txt fetch, retries after a 429, its
 * analytics event and starting the next run.
 */
const HANDED_OFF_RUN_PAGES = 40;

/**
 * The first run on Workers Free (the deploy sets WORKERS_PLAN from its plan
 * check): it can't hit the limit to learn it, and starting the next run is a
 * subrequest too, so it stops early enough to hand off, with room for
 * discovery's robots.txt and sitemap fetches.
 */
const FIRST_FREE_RUN_PAGES = 25;

/** How many pages one workflow run of a crawl may fetch. */
export function crawlRunPages(handedOff: boolean | undefined) {
  if (handedOff) return HANDED_OFF_RUN_PAGES;
  return env.WORKERS_PLAN === "free" ? FIRST_FREE_RUN_PAGES : Infinity;
}
