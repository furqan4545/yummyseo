/**
 * The whole-site AI analysis. The crawl keeps only each page's title,
 * description and counts, so this reads each page's text again and asks the
 * Quick model what is wrong on it, a few pages per call. A run is a
 * background job (AuditAiWorkflow): the pages are queued, then
 * reviewed and saved a few at a time on the server, so a reload or a closed
 * tab loses nothing. Billing works as the AI report's: AI pages reserved
 * before each model call, one per page reviewed, settled once the reviews
 * are saved and given back on failure. Only pages this audit crawled can be
 * read, never another URL.
 */
import { env } from "cloudflare:workers";
import { generateText, Output } from "ai";
import { chunk } from "remeda";
import { AiPagesService } from "@/server/billing/ai-pages/AiPagesService";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { AuditAiPageReviewRepository } from "@/server/features/audit/repositories/AuditAiPageReviewRepository";
import { AuditRepository } from "@/server/features/audit/repositories/AuditRepository";
import { MAX_HTML_BYTES, readTextUpTo } from "@/server/lib/audit/html-response";
import { auditRequestHeaders } from "@/server/lib/audit/web-bot-auth";
import { AppError, asAppError, describeError } from "@/server/lib/errors";
import {
  buildChatAgentModel,
  getOpenRouterAccess,
} from "@/server/lib/openrouter";
import { publicFetch } from "@/server/lib/public-fetch";
import { getWorkersEnv } from "@/server/lib/runtime-env";
import { startWorkflow } from "@/server/lib/startWorkflow";
import {
  PAGE_REVIEW_SYSTEM_PROMPT,
  toStoredReviews,
  type ReadPage,
} from "./auditAiPageReviewInput";
import {
  FREE_AI_PREVIEW_PAGES,
  PAGE_REVIEW_BATCH,
  PAGE_REVIEW_TEXT_CHARS,
  aiPageReviewModelSchema,
  auditAiPageReviewSchema,
  type AiPageReviewRow,
  type AiPageReviewStatus,
  type AuditAiPageReview,
} from "@/shared/audit-ai-page-review";
import {
  AI_REPORT_MODELS,
  PAGE_MAX_OUTPUT_TOKENS,
  PAGE_REVIEW_MODEL,
  aiRunPages,
} from "@/shared/audit-ai-report";
import { isGuestEmail } from "@/shared/guest-account";

const MODEL_TIMEOUT_MS = 150_000;
const PAGE_FETCH_TIMEOUT_MS = 15_000;

type Customer = BillingCustomerContext & { projectId: string };

async function requireAudit(auditId: string, projectId: string) {
  const audit = await AuditRepository.getAuditForProject(auditId, projectId);
  if (!audit) throw new AppError("NOT_FOUND");
  return audit;
}

function parseReview(json: string | null): AuditAiPageReview | null {
  if (!json) return null;
  try {
    const parsed = auditAiPageReviewSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** A page's headings and visible text, read again; null when it isn't HTML. */
async function readPage(url: string) {
  try {
    const response = await publicFetch(url, {
      headers: {
        Accept: "text/html,application/xhtml+xml",
        ...(await auditRequestHeaders(url, null)),
      },
      redirect: "manual",
      signal: AbortSignal.timeout(PAGE_FETCH_TIMEOUT_MS),
    });
    const type = response.headers.get("content-type") ?? "";
    if (
      response.status < 200 ||
      response.status >= 300 ||
      !type.includes("text/html")
    ) {
      await response.body?.cancel();
      return null;
    }
    const html = await readTextUpTo(response, MAX_HTML_BYTES);
    // Loaded on use, as the crawler does: the parser is large.
    const { analyzeHtml } = await import("@/server/lib/audit/page-analyzer");
    const page = analyzeHtml(html, url, response.status, 0);
    return {
      headings: page.h1s.filter(Boolean).slice(0, 3),
      text: page.bodyText.slice(0, PAGE_REVIEW_TEXT_CHARS),
    };
  } catch {
    return null;
  }
}

/** No change to any page of a run for this long means its job stopped. */
const STALLED_AFTER_MS = 10 * 60_000;

const isUnfinished = (status: AiPageReviewStatus | null) =>
  status === "queued" || status === "running";

/**
 * Every page the analysis covers, with its status and review. Pages of a run
 * whose job stopped read as failed, so they can be run again.
 */
async function readPages(auditId: string): Promise<AiPageReviewRow[]> {
  const rows = await AuditAiPageReviewRepository.listPages(auditId);
  const lastChange = Math.max(
    0,
    ...rows.map((row) => (row.changedAt ? Date.parse(row.changedAt) : 0)),
  );
  const stalled = Date.now() - lastChange > STALLED_AFTER_MS;
  return rows.map((row) => {
    const stopped = stalled && isUnfinished(row.status);
    return {
      url: row.url,
      title: row.title ?? "",
      metaDescription: row.metaDescription ?? "",
      status: stopped ? "failed" : row.status,
      review: parseReview(row.reviewJson),
      model: row.model,
      errorCode: stopped ? "UPSTREAM_UNAVAILABLE" : row.errorCode,
    };
  });
}

async function list(auditId: string, projectId: string) {
  await requireAudit(auditId, projectId);
  return readPages(auditId);
}

function requireOpenRouter(workersEnv: Partial<Env>) {
  const access = getOpenRouterAccess(workersEnv);
  if (!access) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "OpenRouter is not set up for this deployment (OPENROUTER_API_KEY).",
    );
  }
  return access;
}

/**
 * Starts a run over every page not reviewed yet, failed ones included, as a
 * background job. Does nothing while a run is going. On hosted it is refused
 * up front when the AI pages can't cover every page it would review.
 */
async function start(input: { auditId: string }, customer: Customer) {
  // Paid per page: a guest signs in first, and their audit comes along.
  if (isGuestEmail(customer.userEmail)) {
    throw new AppError(
      "SIGN_IN_REQUIRED",
      "Guests sign in for the AI page review.",
    );
  }
  const { auditId } = input;
  await requireAudit(auditId, customer.projectId);
  requireOpenRouter((await getWorkersEnv()) ?? {});
  const pages = await readPages(auditId);
  if (pages.some((page) => isUnfinished(page.status))) return;
  const urls = pages
    .filter((page) => page.status !== "ready")
    .map((page) => page.url);
  if (urls.length === 0) return;
  await AiPagesService.requireBalance(
    customer.organizationId,
    aiRunPages({
      kind: "review",
      model: PAGE_REVIEW_MODEL,
      pages: urls.length,
    }),
  );
  await AuditAiPageReviewRepository.queue(
    auditId,
    urls,
    AI_REPORT_MODELS[PAGE_REVIEW_MODEL].slug,
  );
  try {
    await startWorkflow(
      env.AUDIT_AI_WORKFLOW,
      {
        id: crypto.randomUUID(),
        // Only the billing fields: the request context is not serializable.
        params: {
          kind: "pages",
          auditId,
          customer: {
            organizationId: customer.organizationId,
            userId: customer.userId,
            userEmail: customer.userEmail,
            projectId: customer.projectId,
          },
        },
      },
      "audit page review",
    );
  } catch (error) {
    await AuditAiPageReviewRepository.failUnfinished(
      auditId,
      urls,
      "UPSTREAM_UNAVAILABLE",
    );
    throw error;
  }
}

type Review = {
  review: AuditAiPageReview | null;
  model: string | null;
  errorCode: string | null;
};

/**
 * A page of a run as the read step left it: its text, or null when it
 * wouldn't load. A step's result, so it stays small and serializable.
 */
export type PreparedPage = {
  url: string;
  title: string;
  metaDescription: string;
  read: { headings: string[]; text: string } | null;
};

/**
 * Reviews up to PAGE_REVIEW_BATCH pages in one model call and saves what it
 * found. A page that wouldn't load is saved as failed and not charged. The
 * model's answer is saved before the pages are settled: it is paid for
 * either way, so a failed settle must not throw it away. A free batch (the
 * free check) reserves nothing. Returns true when the AI pages ran out.
 */
async function reviewBatch(
  auditId: string,
  pages: PreparedPage[],
  access: NonNullable<ReturnType<typeof getOpenRouterAccess>>,
  customer: Customer,
  free: boolean,
) {
  const readable: ReadPage[] = [];
  const reviews = new Map<string, Review>();
  for (const page of pages) {
    if (page.read) {
      readable.push({
        url: page.url,
        title: page.title,
        metaDescription: page.metaDescription,
        ...page.read,
      });
    } else {
      reviews.set(page.url, {
        review: null,
        model: null,
        errorCode: "UPSTREAM_UNAVAILABLE",
      });
    }
  }
  const saveReviews = () =>
    AuditAiPageReviewRepository.save(
      auditId,
      [...reviews].map(([pageUrl, row]) => ({
        pageUrl,
        status: row.review ? "ready" : "failed",
        reviewJson: row.review ? JSON.stringify(row.review) : null,
        model: row.model,
        errorCode: row.errorCode,
      })),
    );
  if (readable.length === 0) {
    await saveReviews();
    return false;
  }

  const chosen = AI_REPORT_MODELS[PAGE_REVIEW_MODEL];
  let reservationId: string | null = null;
  let answer;
  try {
    reservationId = free
      ? null
      : await AiPagesService.reserve({
          organizationId: customer.organizationId,
          kind: "review",
          auditId,
          pages: aiRunPages({
            kind: "review",
            model: PAGE_REVIEW_MODEL,
            pages: readable.length,
          }),
        });
    const model = buildChatAgentModel(access, chosen.slug, "medium");
    answer = await generateText({
      model,
      output: Output.object({ schema: aiPageReviewModelSchema }),
      // Reasoning counts toward the cap.
      maxOutputTokens: PAGE_MAX_OUTPUT_TOKENS * readable.length,
      abortSignal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
      system: PAGE_REVIEW_SYSTEM_PROMPT,
      prompt: JSON.stringify({
        pages: readable.map((page, index) => ({
          id: String(index + 1),
          url: page.url,
          title: page.title || null,
          titleLength: page.title.length,
          description: page.metaDescription || null,
          descriptionLength: page.metaDescription.length,
          headings: page.headings,
          text: page.text,
        })),
      }),
    });
  } catch (error) {
    await AiPagesService.end(reservationId, "returned");
    const failure =
      asAppError(error) ??
      new AppError("UPSTREAM_UNAVAILABLE", describeError(error));
    const outOfCredits = failure.code === "INSUFFICIENT_CREDITS";
    if (!outOfCredits) {
      console.error("audit_ai_page_review:failed", {
        auditId,
        error: describeError(error),
      });
    }
    for (const page of readable) {
      reviews.set(page.url, {
        review: null,
        model: null,
        errorCode: failure.code,
      });
    }
    await saveReviews();
    return outOfCredits;
  }

  const stored = toStoredReviews(answer.output, readable);
  const reviewedBy = answer.response.modelId || chosen.slug;
  readable.forEach((page, index) => {
    const pageReview = stored[index] ?? null;
    reviews.set(page.url, {
      review: pageReview,
      model: reviewedBy,
      errorCode: pageReview ? null : "UPSTREAM_UNAVAILABLE",
    });
  });
  try {
    await saveReviews();
  } catch (error) {
    // Nothing was saved to pay for.
    await AiPagesService.end(reservationId, "returned");
    throw error;
  }
  await AiPagesService.end(reservationId, "settled");
  return false;
}

/**
 * The read step of a run: each page's text, fetched and parsed. Free, and
 * safe to repeat, so the CPU it takes never shares a step with a paid model
 * call.
 */
async function preparePages(
  input: { auditId: string; urls: string[] },
  customer: Customer,
): Promise<PreparedPage[]> {
  await requireAudit(input.auditId, customer.projectId);
  const pages = await AuditAiPageReviewRepository.getPages(
    input.auditId,
    input.urls,
  );
  return Promise.all(
    pages.map(async (page) => ({
      url: page.url,
      title: (page.title ?? "").trim(),
      metaDescription: (page.metaDescription ?? "").trim(),
      read: await readPage(page.url),
    })),
  );
}

/**
 * The paid step of a run: claims the queued pages among `pages`, so no page
 * is reviewed or charged twice, and reviews them from the read step's text,
 * the model calls side by side. `free` is the free check: at most
 * FREE_AI_PREVIEW_PAGES pages, and nothing reserved or settled. Returns
 * whether the AI pages ran out, which ends the run.
 */
async function reviewPages(
  input: { auditId: string; pages: PreparedPage[]; free?: boolean },
  customer: Customer,
) {
  const { auditId } = input;
  const free = input.free === true;
  await requireAudit(auditId, customer.projectId);
  const urls = (
    free ? input.pages.slice(0, FREE_AI_PREVIEW_PAGES) : input.pages
  ).map((page) => page.url);
  const claimed = new Set(
    await AuditAiPageReviewRepository.claim(auditId, urls),
  );
  if (claimed.size === 0) return { outOfCredits: false };
  const access = requireOpenRouter((await getWorkersEnv()) ?? {});
  const pages = input.pages.filter((page) => claimed.has(page.url));
  const results = await Promise.all(
    chunk(pages, PAGE_REVIEW_BATCH).map((batch) =>
      reviewBatch(auditId, batch, access, customer, free),
    ),
  );
  // A claimed page that is no longer in the audit was not reviewed.
  await AuditAiPageReviewRepository.failUnfinished(
    auditId,
    [...claimed],
    "UPSTREAM_UNAVAILABLE",
  );
  return { outOfCredits: results.includes(true) };
}

export const AuditAiPageReviewService = {
  list,
  start,
  preparePages,
  reviewPages,
  queuedUrls: AuditAiPageReviewRepository.queuedUrls,
  failUnfinished: AuditAiPageReviewRepository.failUnfinished,
} as const;
