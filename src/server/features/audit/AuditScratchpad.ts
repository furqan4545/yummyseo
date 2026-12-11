/**
 * Per-audit crawl scratchpad — a SQLite-backed Durable Object.
 *
 * Holds all transient crawl state for one audit (id = auditId): the frontier
 * (URL queue + seen-set), each page's internal link targets, and a slim
 * mirror of page rows. This keeps chatty crawl-loop writes off Postgres,
 * removes the ~1MiB Workflow step-output limits (nothing large flows through
 * step returns anymore), and gives the finalize link checks a local SQL
 * database.
 *
 * Lifecycle: seeded by the discover-urls step, read/written by every crawl
 * chunk, queried once at finalize, then destroyed on success — except when
 * the crawl stopped at its page limit, or pages failed to load: then the
 * frontier is kept so the audit can be continued from where it stopped, or
 * its failed pages retried. A self-cleanup alarm set on every
 * construction guarantees any instantiation — including a write racing in
 * after destroy() — is wiped after 7 days (failed audits' state doubles as
 * the resume/debug artifact until then).
 *
 * SQL mutations are synchronous; key-value checkpoints await durable writes.
 * Writes are idempotent: the workflow retries steps, so
 * every insert is OR IGNORE / OR REPLACE on a stable key.
 */
import { DurableObject, env } from "cloudflare:workers";
import type { CrawlThrottleState } from "@/server/lib/audit/crawl-throttle";
import { parseRobotsTxt } from "@/server/lib/audit/discovery";
import {
  BROKEN_LINKS_SQL,
  FRONTIER_CLAIM_SQL,
  FRONTIER_DISCOVER_SQL,
  ORPHAN_PAGES_SQL,
  SCRATCHPAD_SCHEMA_SQL,
} from "@/server/features/audit/scratchpad-sql";

export interface ClaimedUrl {
  url: string;
  /** Clicks from the start URL; null when only reachable via sitemap. */
  depth: number | null;
  inSitemap: boolean;
}

interface ClaimedChunk {
  urls: ClaimedUrl[];
  /**
   * True when a prior attempt of this chunk already claimed work — i.e. the
   * caller is a workflow step retry after that attempt died mid-crawl. The
   * crawler uses this to retry far more conservatively (the usual cause of a
   * dead attempt is exceededMemory).
   */
  isRetry: boolean;
}

export interface FrontierStats {
  /** Pages attempted (crawled or errored) so far. */
  attempted: number;
  /** URLs still waiting to be crawled. */
  pending: number;
  /** Every URL ever enqueued (attempted + pending + leased). */
  seen: number;
}

/** Where a crawl that stopped at its page limit can pick up again. */
export interface FrontierResume extends FrontierStats {
  /** The last chunk number used; a continued crawl numbers its chunks after it. */
  lastChunkNo: number;
}

interface ScratchpadPageRow {
  pageId: string;
  url: string;
  statusCode: number;
  fetchClass: string;
  redirectUrl: string | null;
}

/** One crawled page's internal link targets — the whole row is one write. */
export interface ScratchpadPageLinksRow {
  pageId: string;
  url: string;
  /** Same-origin link targets, already deduped by the page analyzer. */
  targets: string[];
}

interface RecordBatchInput {
  /** URLs whose crawl attempt finished (successfully or not). */
  crawledUrls: string[];
  pages: ScratchpadPageRow[];
  links: ScratchpadPageLinksRow[];
  /** Newly discovered same-origin URLs to enqueue (already policy-filtered). */
  discovered: Array<{ url: string; depth: number | null }>;
}

interface BrokenLinkRow {
  sourcePageId: string;
  sourceUrl: string;
  targetUrl: string;
  targetStatus: number;
}

interface OrphanPageRow {
  pageId: string;
  url: string;
}

const BROKEN_LINK_ISSUE_CAP = 2_000;
const CLEANUP_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
/**
 * Stop storing link targets once the database reaches this size. The link
 * arrays are the only unbounded-per-page data; a pathological link-dense site
 * could otherwise hit the platform's per-object SQLite cap (1 GB on the free
 * plan self-hosters may run on) and fail the crawl with SQLITE_FULL. Past the
 * budget the crawl continues — the audit just loses link-graph issues.
 */
const LINK_STORAGE_BUDGET_BYTES = 500 * 1024 * 1024;

export class AuditScratchpad extends DurableObject {
  /**
   * destroy() drops the tables, but the object can stay loaded and take more
   * calls, such as a report opened as the crawl finishes. Only the
   * constructor re-creates them, when the object next loads, so until then
   * the readers below answer as for an empty crawl.
   */
  private wiped = false;

  constructor(ctx: DurableObjectState, workerEnv: Env) {
    super(ctx, workerEnv);
    this.ctx.storage.sql.exec(SCRATCHPAD_SCHEMA_SQL);
    // Guarantee the cleanup alarm on EVERY instantiation, not just at seed:
    // any RPC (even one racing in right after destroy()) re-creates the
    // schema, and without an alarm that storage would leak forever.
    // blockConcurrencyWhile gates RPC delivery on its own; the returned
    // promise doesn't need observing (constructors can't await).
    void this.ctx.blockConcurrencyWhile(() => this.ensureCleanupAlarm());
  }

  async seedStart(url: string): Promise<void> {
    this.ctx.storage.sql.exec(
      `INSERT OR IGNORE INTO frontier (url, depth, source, in_sitemap) VALUES (?, 0, 'link', 0)`,
      url,
    );
  }

  async getCrawlThrottle(): Promise<CrawlThrottleState | undefined> {
    return this.ctx.storage.get<CrawlThrottleState>("crawl-throttle");
  }

  async saveCrawlThrottle(state: CrawlThrottleState): Promise<void> {
    await this.ctx.storage.put("crawl-throttle", state);
  }

  async seedSitemapUrls(urls: string[]): Promise<void> {
    for (const url of urls) {
      // Upsert so a URL that already exists (e.g. the start URL) still gets
      // its in-sitemap flag; queue position and depth stay as first seen.
      this.ctx.storage.sql.exec(
        `INSERT INTO frontier (url, depth, source, in_sitemap) VALUES (?, NULL, 'sitemap', 1)
         ON CONFLICT(url) DO UPDATE SET in_sitemap = 1`,
        url,
      );
    }
  }

  /**
   * Lease the next batch of pending URLs for one crawl chunk. Idempotent per
   * chunkNo: a retried step gets back exactly the URLs its failed attempt
   * had leased. `pagesLeft` is what remains of the audit's page budget; the
   * order and how the budget shapes it are on FRONTIER_CLAIM_SQL.
   */
  async claimChunk(
    chunkNo: number,
    limit: number,
    pagesLeft: number,
  ): Promise<ClaimedChunk> {
    const existing = this.selectClaimed(
      `SELECT url, depth, in_sitemap FROM frontier WHERE state = 'leased' AND chunk_no = ?`,
      chunkNo,
    );
    if (existing.length > 0) return { urls: existing, isRetry: true };
    // A retried step whose earlier attempt already crawled this chunk's
    // leases must not claim a fresh set under the same chunk number — that
    // would duplicate work and overshoot the page budget.
    const done = this.ctx.storage.sql
      .exec<{
        n: number;
      }>(
        `SELECT COUNT(*) AS n FROM frontier WHERE chunk_no = ? AND state = 'crawled'`,
        chunkNo,
      )
      .one();
    if (done.n > 0) return { urls: [], isRetry: true };
    if (limit <= 0) return { urls: [], isRetry: false };

    const fresh = this.selectClaimed(
      FRONTIER_CLAIM_SQL,
      pagesLeft - limit,
      limit,
    );
    for (const row of fresh) {
      this.ctx.storage.sql.exec(
        `UPDATE frontier SET state = 'leased', chunk_no = ? WHERE url = ?`,
        chunkNo,
        row.url,
      );
    }
    return { urls: fresh, isRetry: false };
  }

  /** Persist one crawled sub-batch: completions, mirror rows, links, frontier. */
  async recordBatch(input: RecordBatchInput): Promise<FrontierStats> {
    for (const url of input.crawledUrls) {
      this.ctx.storage.sql.exec(
        `UPDATE frontier SET state = 'crawled' WHERE url = ?`,
        url,
      );
    }
    for (const page of input.pages) {
      this.ctx.storage.sql.exec(
        `INSERT OR REPLACE INTO page_mirror (page_id, url, status_code, fetch_class, redirect_url)
         VALUES (?, ?, ?, ?, ?)`,
        page.pageId,
        page.url,
        page.statusCode,
        page.fetchClass,
        page.redirectUrl,
      );
    }
    // Database size only ever grows (deletes happen solely via destroy), so
    // once the budget trips it stays tripped — runFinalizeChecks uses the
    // same comparison to know the link graph is incomplete.
    if (this.ctx.storage.sql.databaseSize < LINK_STORAGE_BUDGET_BYTES) {
      for (const page of input.links) {
        this.ctx.storage.sql.exec(
          `INSERT OR REPLACE INTO page_links (page_id, url, targets_json) VALUES (?, ?, ?)`,
          page.pageId,
          page.url,
          JSON.stringify(page.targets),
        );
      }
    }
    for (const found of input.discovered) {
      this.ctx.storage.sql.exec(FRONTIER_DISCOVER_SQL, found.url, found.depth);
    }
    return this.stats();
  }

  /** Return unattempted leases to the queue (chunk soft-deadline hit). */
  async releaseUrls(urls: string[]): Promise<void> {
    for (const url of urls) {
      this.ctx.storage.sql.exec(
        `UPDATE frontier SET state = 'pending', chunk_no = NULL WHERE url = ? AND state = 'leased'`,
        url,
      );
    }
  }

  async getStats(): Promise<FrontierStats> {
    return this.stats();
  }

  /**
   * Start a continued crawl: push the cleanup alarm out a full period so it
   * can't fire mid-crawl, and say where the earlier crawl stopped. Runs
   * before the continued crawl claims anything, while no other run is live.
   * A run that takes over from one that ran out of subrequests is the same
   * crawl, so it keeps the 429 budget (`sameCrawl`).
   */
  async resume(sameCrawl = false): Promise<FrontierResume> {
    // Nothing to continue: the workflow turns attempted 0 into its own error.
    if (this.wiped)
      return { attempted: 0, pending: 0, seen: 0, lastChunkNo: 0 };
    await this.ctx.storage.setAlarm(Date.now() + CLEANUP_AFTER_MS);
    // A run that failed mid-chunk leaves its leases behind; they go back to
    // the queue, or the continued crawl would never reach them.
    this.ctx.storage.sql.exec(
      `UPDATE frontier SET state = 'pending', chunk_no = NULL WHERE state = 'leased'`,
    );
    // The continued run gets its own 429 waiting budget. The learned pace
    // and any pause the site asked for still hold.
    const throttle = await this.getCrawlThrottle();
    if (throttle && !sameCrawl) {
      await this.saveCrawlThrottle({
        ...throttle,
        refusals: {},
        givenUpRun: 0,
        cooldownMs: 0,
      });
    }
    const { n } = this.ctx.storage.sql
      .exec<{ n: number | null }>(`SELECT MAX(chunk_no) AS n FROM frontier`)
      .one();
    return { ...this.stats(), lastChunkNo: n ?? 0 };
  }

  /**
   * Put pages the crawl already did back in the queue, to fetch them again:
   * a retry of the pages that didn't load.
   */
  async requeue(urls: string[]): Promise<void> {
    for (const url of urls) {
      this.ctx.storage.sql.exec(
        `UPDATE frontier SET state = 'pending', chunk_no = NULL WHERE url = ? AND state = 'crawled'`,
        url,
      );
    }
  }

  /**
   * Before a continued crawl: drop the kept URLs the site's robots.txt (or
   * the audit's excluded paths) no longer allows. The rules may have changed
   * since the URLs were found.
   */
  async dropDisallowed(
    origin: string,
    robotsText: string | null,
    excludePaths: string[] | undefined,
  ): Promise<FrontierStats> {
    const robots = parseRobotsTxt(origin, robotsText, excludePaths);
    const pending = this.ctx.storage.sql
      .exec<{ url: string }>(`SELECT url FROM frontier WHERE state = 'pending'`)
      .toArray();
    for (const { url } of pending) {
      if (robots.isAllowed(url)) continue;
      this.ctx.storage.sql.exec(
        `DELETE FROM frontier WHERE url = ? AND state = 'pending'`,
        url,
      );
    }
    return this.stats();
  }

  /**
   * URLs found but not crawled, in the order the crawl would take them, for
   * the report on an audit that stopped before crawling them. Leases a dead
   * run left behind count as not crawled: resume() puts them back.
   */
  async listPending(
    limit: number,
  ): Promise<{ stats: FrontierStats; urls: ClaimedUrl[] }> {
    if (this.wiped) {
      return { stats: { attempted: 0, pending: 0, seen: 0 }, urls: [] };
    }
    const stats = this.stats();
    const { leased } = this.ctx.storage.sql
      .exec<{
        leased: number;
      }>(`SELECT COUNT(*) AS leased FROM frontier WHERE state = 'leased'`)
      .one();
    return {
      stats: { ...stats, pending: stats.pending + leased },
      urls: this.selectClaimed(
        `SELECT url, depth, in_sitemap FROM frontier WHERE state IN ('pending', 'leased')
         ORDER BY CASE source WHEN 'link' THEN 0 ELSE 1 END, rowid LIMIT ?`,
        limit,
      ),
    };
  }

  /**
   * The two finalize checks that need link edges, as local SQL. Mirrors the
   * former Postgres implementations in multipage.ts exactly.
   */
  async runFinalizeChecks(input: {
    startUrl: string;
    crawlCompleted: boolean;
  }): Promise<{ brokenLinks: BrokenLinkRow[]; orphanPages: OrphanPageRow[] }> {
    // Only flag targets we actually crawled and saw fail — never inferred
    // from absence. Blocked targets (WAF challenges) are excluded: a 403
    // from bot protection is not evidence of a broken link.
    const brokenLinks = this.ctx.storage.sql
      .exec<{
        source_page_id: string;
        source_url: string;
        target_url: string;
        target_status: number;
      }>(BROKEN_LINKS_SQL, BROKEN_LINK_ISSUE_CAP)
      .toArray()
      .map((row) => ({
        sourcePageId: row.source_page_id,
        sourceUrl: row.source_url,
        targetUrl: row.target_url,
        targetStatus: row.target_status,
      }));

    // A live 2xx page is an orphan when no OTHER crawled page links to it
    // and nothing redirects to it. Only meaningful on a completed crawl with
    // a complete link graph — if the storage budget truncated link writes,
    // "no inbound edge" is missing data, not evidence of orphanhood.
    const linkGraphComplete =
      this.ctx.storage.sql.databaseSize < LINK_STORAGE_BUDGET_BYTES;
    const orphanPages =
      input.crawlCompleted && linkGraphComplete
        ? this.ctx.storage.sql
            .exec<{
              page_id: string;
              url: string;
            }>(ORPHAN_PAGES_SQL, input.startUrl)
            .toArray()
            .map((row) => ({ pageId: row.page_id, url: row.url }))
        : [];

    return { brokenLinks, orphanPages };
  }

  /** Wipe all state (success path, or explicit audit deletion). */
  async destroy(): Promise<void> {
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.wiped = true;
  }

  /** Same wipe exposed under the common erasure RPC used by account deletion. */
  async destroyForErasure(): Promise<void> {
    await this.destroy();
  }

  /**
   * Self-cleanup for audits whose workflow died without reaching finalize.
   * Full destroy(), not just deleteAll(): under our compatibility date,
   * deleteAll() does not clear alarm state, and a leftover alarm would keep
   * the object (and its billing) alive.
   */
  async alarm(): Promise<void> {
    await this.destroy();
  }

  private async ensureCleanupAlarm(): Promise<void> {
    const existing = await this.ctx.storage.getAlarm();
    if (existing === null) {
      await this.ctx.storage.setAlarm(Date.now() + CLEANUP_AFTER_MS);
    }
  }

  private selectClaimed(query: string, ...params: number[]): ClaimedUrl[] {
    return this.ctx.storage.sql
      .exec<{ url: string; depth: number | null; in_sitemap: number }>(
        query,
        ...params,
      )
      .toArray()
      .map((row) => ({
        url: row.url,
        depth: row.depth,
        inSitemap: row.in_sitemap === 1,
      }));
  }

  private stats(): FrontierStats {
    const row = this.ctx.storage.sql
      .exec<{ attempted: number; pending: number; seen: number }>(
        `SELECT
           COUNT(*) FILTER (WHERE state = 'crawled') AS attempted,
           COUNT(*) FILTER (WHERE state = 'pending') AS pending,
           COUNT(*) AS seen
         FROM frontier`,
      )
      .one();
    return {
      attempted: row.attempted,
      pending: row.pending,
      seen: row.seen,
    };
  }
}

/** Stub for the audit's scratchpad DO (one instance per audit id). */
export function getAuditScratchpad(auditId: string) {
  // env.d.ts declares the binding untyped (ambient contexts can't import the
  // class); narrow here so callers get typed RPC methods.
  const namespace =
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the binding is declared as this class in wrangler.jsonc
    env.AUDIT_SCRATCHPAD as unknown as DurableObjectNamespace<AuditScratchpad>;
  return namespace.get(namespace.idFromName(auditId));
}
