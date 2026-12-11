/**
 * The whole-site AI review as text an AI agent can act on: every page worst
 * first, each problem with the words on the page it is about and the fix,
 * and what to do with them. One builder for the report's Copy and Download
 * buttons and the get_audit_ai_review MCP tool, so an agent reads the same
 * report people see.
 */
import { sortBy } from "remeda";
import type {
  AiPageReviewRow,
  AuditAiPageReview,
} from "@/shared/audit-ai-page-review";
import type { AuditAiReport } from "@/shared/audit-ai-report";
import { displayPath } from "@/shared/audit-issue-details";
import { getIssueDescriptor } from "@/shared/audit-issues";

type Finding = AuditAiPageReview["findings"][number];

export const AREA_LABEL: Record<Finding["area"], string> = {
  title: "Title",
  description: "Description",
  heading: "Heading",
  content: "Wording",
  "call to action": "Call to action",
  links: "Links",
  other: "Other",
};

const TONE_LABEL: Record<Finding["tone"], string> = {
  red: "Serious",
  yellow: "To improve",
};

/** A page the AI has read, with what it found. */
export type ReviewedRow = AiPageReviewRow & { review: AuditAiPageReview };

export const redCount = (review: AuditAiPageReview) =>
  review.findings.filter((finding) => finding.tone === "red").length;

const hasWork = (review: AuditAiPageReview) =>
  review.findings.length > 0 ||
  Boolean(review.newTitle) ||
  Boolean(review.newDescription);

/**
 * The review's pages by where they stand: the ones to fix, those with
 * serious problems first; the fine ones; the ones it couldn't read; and how
 * many it hasn't reached yet.
 */
export function sortReviewedPages(rows: AiPageReviewRow[]) {
  const checked: ReviewedRow[] = rows.flatMap((row) =>
    row.review ? [{ ...row, review: row.review }] : [],
  );
  const toFix = sortBy(
    checked.filter((row) => hasWork(row.review)),
    [(row) => redCount(row.review), "desc"],
    [(row) => row.review.findings.length, "desc"],
  );
  const fine = checked.filter((row) => !hasWork(row.review));
  const failed = rows.filter((row) => !row.review && row.errorCode);
  return {
    checked,
    toFix,
    fine,
    failed,
    redPages: toFix.filter((row) => redCount(row.review) > 0).length,
    notChecked: rows.length - checked.length - failed.length,
  };
}

const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

const quoted = (text: string) =>
  text ? `"${text}" (${count(text.length, "character")})` : "none";

/** One page: its title and description as they are, each problem, the fix. */
function pageBlock(row: ReviewedRow, host: string) {
  const { review } = row;
  const red = redCount(review);
  return [
    `## ${displayPath(row.url, host)}: ${count(review.findings.length, "problem")}${red > 0 ? `, ${red} serious` : ""}`,
    `URL: ${row.url}`,
    `Title now: ${quoted(row.title)}`,
    `Description now: ${quoted(row.metaDescription)}`,
    ...review.findings.flatMap((finding) => [
      `- ${TONE_LABEL[finding.tone]} · ${AREA_LABEL[finding.area]}: ${finding.problem}`,
      ...(finding.quote ? [`  Words on the page: "${finding.quote}"`] : []),
      `  Fix: ${finding.fix}`,
    ]),
    ...(review.newTitle ? [`New title: ${quoted(review.newTitle)}`] : []),
    ...(review.newDescription
      ? [`New description: ${quoted(review.newDescription)}`]
      : []),
  ];
}

/** What an agent does with the pages, for one page or many. */
export function reviewSteps(many: boolean) {
  return [
    "What to do:",
    `1. Find where ${many ? "each page's" : "the page's"} words live: templates, content files or metadata in this codebase, or the CMS if the site uses one.`,
    `2. ${many ? "Work page by page, serious problems first. " : ""}Change the quoted words as each fix says. Where a fix gives the new words, use them; otherwise write new ones in the site's own voice.`,
    "3. Use the new title and description where given, unless they say something untrue about the page. Keep titles under 60 characters and descriptions under 160.",
    ...(many
      ? [
          "4. When the same problem shows on many pages, fix the shared template or component once.",
        ]
      : []),
    `${many ? 5 : 4}. Change only what is listed, and don't invent facts, prices or features. If a fix needs one you don't know, ask me.`,
    `${many ? 6 : 5}. Check each changed page's rendered HTML (run the site locally if you can).`,
    `${many ? 7 : 6}. Tell me what you changed, and which problems you skipped and why.`,
  ];
}

type ReviewInput = {
  host: string;
  projectId: string;
  auditId: string;
  rows: AiPageReviewRow[];
  /** The AI summary of the audit, when one is written. */
  report: AuditAiReport | null;
};

/** The AI summary's verdict and first fixes, as Markdown. */
export function summaryLines(report: AuditAiReport | null) {
  if (!report) return [];
  return [
    "# Summary",
    report.verdict,
    ...(report.fixFirst.length > 0
      ? [
          "",
          "Fix these first:",
          ...report.fixFirst.map((item) => {
            const issue = item.issueType
              ? getIssueDescriptor(item.issueType)?.title
              : null;
            return `- ${item.action}${issue ? ` (${issue})` : ""}`;
          }),
        ]
      : []),
  ];
}

/** Where the review stands, in one sentence. */
export function tallyLine(pages: ReturnType<typeof sortReviewedPages>) {
  const parts = [
    pages.redPages > 0 ? `${pages.redPages} with serious problems` : null,
    `${pages.toFix.length - pages.redPages} to improve`,
    `${pages.fine.length} fine`,
    pages.failed.length > 0 ? `${pages.failed.length} it couldn't read` : null,
    pages.notChecked > 0 ? `${pages.notChecked} not checked yet` : null,
  ].filter((part) => part !== null);
  return `The review read ${count(pages.checked.length, "page")}: ${parts.join(", ")}.`;
}

/**
 * The whole review as one prompt for an AI coding agent. `more` adds the
 * rest of the report, already as Markdown (the audit's own checks).
 */
export function aiReviewPrompt(input: ReviewInput, more: string[] = []) {
  const { host, rows } = input;
  const pages = sortReviewedPages(rows);
  return [
    `Fix the problems an AI review found on the pages of ${host}.`,
    "",
    tallyLine(pages),
    "Each page below shows its title and description as they are now, then each problem: Serious or To improve, the part of the page, the exact words on the page, and the fix.",
    "",
    ...reviewSteps(true),
    "",
    `Once the changes are live, audit the site again in YummySEO to check them. With the YummySEO MCP connected, get_audit_ai_review with projectId "${input.projectId}" and auditId "${input.auditId}" returns this report (pass url for one page), and run_site_audit starts the new audit.`,
    ...(input.report ? ["", ...summaryLines(input.report)] : []),
    "",
    `# Pages to fix (${pages.toFix.length})`,
    ...pages.toFix.flatMap((row) => ["", ...pageBlock(row, host)]),
    ...(pages.fine.length > 0
      ? [
          "",
          `# Fine, nothing to change (${pages.fine.length})`,
          ...pages.fine.map((row) => `- ${displayPath(row.url, host)}`),
        ]
      : []),
    ...(pages.failed.length > 0
      ? [
          "",
          `# Couldn't be read (${pages.failed.length})`,
          ...pages.failed.map((row) => `- ${row.url}`),
        ]
      : []),
    ...more,
  ].join("\n");
}

/** One page's problems as a prompt, for fixing it on its own. */
export function pageReviewPrompt(row: ReviewedRow, host: string) {
  return [
    `Fix the problems an AI review found on ${row.url}.`,
    "",
    ...reviewSteps(false),
    "",
    ...pageBlock(row, host),
  ].join("\n");
}
