/**
 * The AI report of a finished site audit: its price, the shape the model
 * writes, the shape we store and show, and the states the report goes
 * through. Shared by the audit results UI and the server.
 */
import { z } from "zod";
import { aiPagesText } from "@/shared/ai-pages";
import type { ErrorCode } from "@/shared/error-codes";

/**
 * The models a person picks from for the summary, cheapest first. The
 * server takes only these ids, never a model name from the client. Token
 * prices are OpenRouter's, per million tokens (checked 10 Dec 2026). A
 * report written by a model no longer offered still shows its name
 * (aiReportModelName).
 */
export const AI_REPORT_MODEL_IDS = ["quick", "thorough"] as const;
export type AiReportModelId = (typeof AI_REPORT_MODEL_IDS)[number];

export const AI_REPORT_MODELS: Record<
  AiReportModelId,
  {
    label: string;
    name: string;
    slug: string;
    note: string;
    inputUsdPerMillion: number;
    outputUsdPerMillion: number;
  }
> = {
  quick: {
    label: "Quick",
    name: "DeepSeek V4.1 Flash",
    // Pinned, not the "-latest" alias, so the model doesn't change under it.
    slug: "deepseek/deepseek-v4.1-flash-1017",
    note: "The lowest cost. A good first look.",
    inputUsdPerMillion: 0.045,
    outputUsdPerMillion: 0.25,
  },
  thorough: {
    label: "Sonnet",
    name: "Claude Sonnet 5.5",
    slug: "anthropic/claude-sonnet-5.5",
    note: "Sharper priorities and fix steps.",
    inputUsdPerMillion: 2,
    outputUsdPerMillion: 10,
  },
};

export const DEFAULT_AI_REPORT_MODEL: AiReportModelId = "quick";

/** The whole-site page review always runs on Quick; there is no choice. */
export const PAGE_REVIEW_MODEL = "quick" satisfies AiReportModelId;

/** A hosted AI run: the audit's summary, or `pages` pages reviewed. */
type AiRun =
  | { kind: "summary"; model: AiReportModelId }
  | { kind: "review"; model: typeof PAGE_REVIEW_MODEL; pages: number };

// A run's hosted price in AI pages (@/shared/ai-pages): a summary per run,
// a review per page reviewed.
const AI_RUN_PAGES = {
  summary: { quick: 5, thorough: 175 },
  review: { quick: 1 },
} as const satisfies {
  summary: Record<AiReportModelId, number>;
  review: Record<typeof PAGE_REVIEW_MODEL, number>;
};

/**
 * The AI pages a hosted run spends, taken only once its result is saved.
 * The one place a run's price is worked out, for the server that charges it
 * and the pages that show it.
 */
export function aiRunPages(run: AiRun) {
  return run.kind === "summary"
    ? AI_RUN_PAGES.summary[run.model]
    : AI_RUN_PAGES.review[run.model] * run.pages;
}

/**
 * The most one report can use: the audit summary is capped at 60,000
 * characters (about 15,000 tokens) plus the instructions, and the answer,
 * reasoning included, at AI_REPORT_MAX_OUTPUT_TOKENS.
 */
const AI_REPORT_MAX_INPUT_TOKENS = 16_000;
export const AI_REPORT_MAX_OUTPUT_TOKENS = 16_000;

/** USD as "up to 20¢" or "up to $1.40", rounded up to a cent. */
function upToText(usd: number) {
  const cents = Math.max(1, Math.ceil(usd * 100));
  return cents < 100 ? `up to ${cents}¢` : `up to $${(cents / 100).toFixed(2)}`;
}

const costUsd = (
  model: AiReportModelId,
  inputTokens: number,
  outputTokens: number,
) =>
  (inputTokens * AI_REPORT_MODELS[model].inputUsdPerMillion +
    outputTokens * AI_REPORT_MODELS[model].outputUsdPerMillion) /
  1_000_000;

/**
 * What a summary costs: AI pages on hosted, for example "5 AI pages", else the
 * most it can cost on the person's own OpenRouter key, for example "up to
 * 20¢".
 */
export function aiReportCostText(model: AiReportModelId, hosted: boolean) {
  if (hosted) return aiPagesText(aiRunPages({ kind: "summary", model }));
  return upToText(
    costUsd(model, AI_REPORT_MAX_INPUT_TOKENS, AI_REPORT_MAX_OUTPUT_TOKENS),
  );
}

/**
 * The most a page uses in a whole-site analysis: its text (about 6,000
 * characters) and the instructions in, and its share of a batch's answer
 * out.
 */
const PAGE_MAX_INPUT_TOKENS = 3_000;
export const PAGE_MAX_OUTPUT_TOKENS = 4_000;

/**
 * What reviewing `pages` pages costs: AI pages on hosted, else the most it
 * can cost on the person's own OpenRouter key.
 */
export function aiPageReviewCostText(pages: number, hosted: boolean) {
  if (hosted) {
    return aiPagesText(
      aiRunPages({ kind: "review", model: PAGE_REVIEW_MODEL, pages }),
    );
  }
  return upToText(
    costUsd(
      PAGE_REVIEW_MODEL,
      PAGE_MAX_INPUT_TOKENS * pages,
      PAGE_MAX_OUTPUT_TOKENS * pages,
    ),
  );
}

/**
 * A stored model slug by its name, for example "Claude Sonnet 5.5"; a model
 * no longer offered by its id, for example "gpt-5.6-luna".
 */
export function aiReportModelName(slug: string) {
  const known = Object.values(AI_REPORT_MODELS).find(
    (m) => slug === m.slug || slug.startsWith(`${m.slug}-`),
  );
  return known?.name ?? slug.slice(slug.indexOf("/") + 1);
}

/**
 * What the model is asked to write: short lines only, no paragraphs. The
 * red and yellow marks on each page come from fixed rules
 * (audit-page-marks), not from the model; it adds the fixes. Loose on
 * purpose: some providers' structured output can't compile length or
 * count rules, so the server enforces those after generation
 * (auditAiReportSchema).
 */
export const aiReportModelSchema = z.object({
  verdict: z
    .string()
    .describe("One short sentence on the state of the site, under 15 words."),
  fixFirst: z
    .array(
      z.object({
        issueType: z
          .string()
          .describe("The `type` of the issue from the input's issues."),
        action: z
          .string()
          .describe("What to do, as one command under 12 words."),
      }),
    )
    .describe("3 to 5 actions, the most important first."),
  pages: z
    .array(
      z.object({
        page: z
          .string()
          .describe("A `page` path copied exactly from the input's pages."),
        fixes: z
          .array(z.string())
          .describe("1 to 3 commands for this page, each under 12 words."),
        newTitle: z
          .string()
          .describe(
            "A better title of 30 to 60 characters when the page has a title problem, else an empty string.",
          ),
        newDescription: z
          .string()
          .describe(
            "A better meta description of 70 to 155 characters when the page has a description problem, else an empty string.",
          ),
      }),
    )
    .describe("One entry for each page in the input's pages."),
  good: z
    .array(z.string())
    .describe("Up to 3 things the site does well, each under 10 words."),
  aiAnswers: z
    .array(z.string())
    .describe(
      "Up to 3 commands that help AI answers cite the site, each under 15 words.",
    ),
});

export type AiReportModelOutput = z.infer<typeof aiReportModelSchema>;

/** Caps the server clamps model output to before it stores a report. */
export const AI_REPORT_LIMITS = {
  verdict: 200,
  fixFirst: 5,
  action: 160,
  issueType: 100,
  pages: 12,
  page: 300,
  pageFixes: 3,
  title: 120,
  description: 320,
  good: 3,
  aiAnswers: 3,
  line: 200,
} as const;

const text = (max: number) => z.string().trim().min(1).max(max);

/**
 * A stored report, as the results UI renders it. `version` 2 is the visual
 * report; a stored report of an older shape doesn't parse and is replaced
 * by the next run.
 */
export const auditAiReportSchema = z.object({
  version: z.literal(2),
  verdict: text(AI_REPORT_LIMITS.verdict),
  fixFirst: z
    .array(
      z.object({
        // Absent when the model named a type the audit doesn't have.
        issueType: text(AI_REPORT_LIMITS.issueType).optional(),
        action: text(AI_REPORT_LIMITS.action),
      }),
    )
    .max(AI_REPORT_LIMITS.fixFirst),
  pages: z
    .array(
      z.object({
        page: text(AI_REPORT_LIMITS.page),
        fixes: z
          .array(text(AI_REPORT_LIMITS.line))
          .max(AI_REPORT_LIMITS.pageFixes),
        newTitle: text(AI_REPORT_LIMITS.title).optional(),
        newDescription: text(AI_REPORT_LIMITS.description).optional(),
      }),
    )
    .max(AI_REPORT_LIMITS.pages),
  good: z.array(text(AI_REPORT_LIMITS.line)).max(AI_REPORT_LIMITS.good),
  aiAnswers: z
    .array(text(AI_REPORT_LIMITS.line))
    .max(AI_REPORT_LIMITS.aiAnswers),
});

export type AuditAiReport = z.infer<typeof auditAiReportSchema>;

/**
 * Where an audit's AI report stands. `stale` means the audit was continued
 * after the report was written, so it no longer covers every page.
 */
export type AuditAiReportState =
  | { status: "none" }
  | { status: "generating"; startedAt: string }
  | { status: "failed"; errorCode: ErrorCode }
  | {
      status: "ready";
      report: AuditAiReport;
      model: string;
      generatedAt: string;
      stale: boolean;
    };
