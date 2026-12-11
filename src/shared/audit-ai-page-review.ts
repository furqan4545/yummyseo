/**
 * The whole-site AI analysis: the AI reads every crawled page's text and
 * lists what is wrong on it (weak wording, missing pieces, problems), each
 * with the exact words it is about, so the report can mark them red or
 * yellow, and how to fix it. Shared by the server, which asks and stores,
 * and the results UI, which shows every page.
 */
import { z } from "zod";

/** Pages reviewed in one model call. */
export const PAGE_REVIEW_BATCH = 3;
/** The most pages a whole-site analysis lists and reviews. */
export const PAGE_REVIEW_MAX_PAGES = 500;
/** Page text the model reads per page, in characters. */
export const PAGE_REVIEW_TEXT_CHARS = 6_000;
/**
 * Pages of a finished hosted audit the AI checks for free, once, on Quick,
 * guests included: the start page, then the pages with the most problems.
 * Checking the rest is paid in AI pages. At most PAGE_REVIEW_BATCH * 2, so
 * the free check runs in one workflow step (AuditAiWorkflow).
 */
export const FREE_AI_PREVIEW_PAGES = 5;

export const PAGE_REVIEW_AREAS = [
  "title",
  "description",
  "heading",
  "content",
  "call to action",
  "links",
  "other",
] as const;

const tones = ["red", "yellow"] as const;

/**
 * What the model writes for a batch of pages. Loose on purpose (no length
 * or count rules some providers can't compile); the server clamps it into
 * auditAiPageReviewSchema.
 */
export const aiPageReviewModelSchema = z.object({
  pages: z
    .array(
      z.object({
        id: z.string().describe("The page's `id` from the input."),
        findings: z
          .array(
            z.object({
              tone: z
                .enum(tones)
                .describe(
                  "red when it hurts readers or rankings badly (wrong, broken, misleading, missing); yellow when it could be better.",
                ),
              area: z.enum(PAGE_REVIEW_AREAS),
              quote: z
                .string()
                .describe(
                  "The exact words from the page this is about, copied character for character, under 20 words; an empty string when something is missing.",
                ),
              problem: z.string().describe("What is wrong, under 12 words."),
              fix: z
                .string()
                .describe(
                  "What to do, or the rewritten words, under 25 words.",
                ),
            }),
          )
          .describe("Up to 6 problems, the worst first. Empty when fine."),
        newTitle: z
          .string()
          .describe(
            "A better title of 30 to 60 characters when the title is weak, else an empty string.",
          ),
        newDescription: z
          .string()
          .describe(
            "A better meta description of 70 to 155 characters when it is weak, else an empty string.",
          ),
      }),
    )
    .describe("One entry for each page in the input."),
});

export type AiPageReviewModelOutput = z.infer<typeof aiPageReviewModelSchema>;

export const PAGE_REVIEW_LIMITS = {
  findings: 8,
  quote: 300,
  problem: 160,
  fix: 300,
  title: 120,
  description: 320,
} as const;

const text = (max: number) => z.string().trim().min(1).max(max);

/** One page's stored review, as the results UI shows it. */
export const auditAiPageReviewSchema = z.object({
  findings: z
    .array(
      z.object({
        tone: z.enum(tones),
        area: z.enum(PAGE_REVIEW_AREAS),
        // Absent when it is about something missing, or the words weren't
        // found on the page.
        quote: text(PAGE_REVIEW_LIMITS.quote).optional(),
        problem: text(PAGE_REVIEW_LIMITS.problem),
        fix: text(PAGE_REVIEW_LIMITS.fix),
      }),
    )
    .max(PAGE_REVIEW_LIMITS.findings),
  newTitle: text(PAGE_REVIEW_LIMITS.title).optional(),
  newDescription: text(PAGE_REVIEW_LIMITS.description).optional(),
});

export type AuditAiPageReview = z.infer<typeof auditAiPageReviewSchema>;

/**
 * Where a page stands in a whole-site analysis: waiting its turn, being
 * reviewed now, done, or not reviewed (errorCode says why).
 */
export const PAGE_REVIEW_STATUSES = [
  "queued",
  "running",
  "ready",
  "failed",
] as const;
export type AiPageReviewStatus = (typeof PAGE_REVIEW_STATUSES)[number];

/** A page of the audit and, once reviewed, what the AI found on it. */
export type AiPageReviewRow = {
  url: string;
  title: string;
  metaDescription: string;
  /** Null until an analysis includes the page. */
  status: AiPageReviewStatus | null;
  review: AuditAiPageReview | null;
  /** The model that reviewed it, or the one a queued page will use. */
  model: string | null;
  /** Set when the page couldn't be read or reviewed. */
  errorCode: string | null;
};
