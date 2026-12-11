/**
 * Pure helpers that turn stored audit issues into readable text: issue groups
 * in report order, URLs as site paths, and one line of detail per issue.
 * Shared by the results UI, the copyable prompts and the server's AI report.
 */
import { z } from "zod";
import { sort } from "remeda";
import {
  getIssueDescriptor,
  ISSUE_SEVERITY_ORDER,
  type IssueSeverity,
} from "@/shared/audit-issues";

export type IssueGroup = {
  issueType: string;
  severity: IssueSeverity;
  title: string;
  explanation: string;
  howToFix: string;
  count: number;
};

export function resolveIssueSeverity(issue: {
  issueType: string;
  severity: string;
}): IssueSeverity {
  const descriptor = getIssueDescriptor(issue.issueType);
  if (descriptor) return descriptor.severity;
  return issue.severity === "critical" || issue.severity === "warning"
    ? issue.severity
    : "info";
}

/** Issue types, worst first, then by how many pages they touch. */
export function toIssueGroups(
  summaries: { issueType: string; severity: string; count: number }[],
): IssueGroup[] {
  const groups = summaries.map((summary) => {
    const descriptor = getIssueDescriptor(summary.issueType);
    return {
      issueType: summary.issueType,
      severity: resolveIssueSeverity(summary),
      title: descriptor?.title ?? summary.issueType,
      explanation: descriptor?.explanation ?? "",
      howToFix: descriptor?.howToFix ?? "",
      count: summary.count,
    };
  });
  return sort(
    groups,
    (a, b) =>
      ISSUE_SEVERITY_ORDER[a.severity] - ISSUE_SEVERITY_ORDER[b.severity] ||
      b.count - a.count,
  );
}

/**
 * A URL as a path when it is on the site's main host, so lists read as a
 * site map; other hosts keep their name. The query string stays: the crawler
 * keeps ?page=2 and ?sort=price as pages of their own.
 */
export function displayPath(url: string, canonicalHost: string) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  const path = parsed.pathname + parsed.search;
  return parsed.hostname === canonicalHost ? path : parsed.hostname + path;
}

// AuditRepository is the only writer and always stores JSON.stringify of a
// details object.
const detailsSchema = z.record(z.string(), z.unknown());

function parseDetails(detailsJson: string | null): Record<string, unknown> {
  if (!detailsJson) return {};
  const parsed = detailsSchema.safeParse(JSON.parse(detailsJson));
  return parsed.success ? parsed.data : {};
}

const num = (value: unknown) =>
  typeof value === "number" ? value.toLocaleString("en-US") : null;
const str = (value: unknown) => (typeof value === "string" ? value : null);
const plain = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

type Describe = (
  d: Record<string, unknown>,
  path: (value: unknown) => string | null,
) => string | null;

const textLength: Describe = (d) => {
  const text = str(d.title) ?? str(d.description);
  const rule = d.max != null ? `max ${num(d.max)}` : `min ${num(d.min)}`;
  return (
    [
      text ? `“${text}”` : null,
      d.length != null ? `${num(d.length)} characters, ${rule}` : null,
    ]
      .filter(Boolean)
      .join(" · ") || null
  );
};

const duplicates: Describe = (d, path) => {
  const others = Array.isArray(d.otherUrls)
    ? d.otherUrls.map(path).filter(Boolean)
    : [];
  const count = typeof d.groupSize === "number" ? d.groupSize - 1 : 0;
  if (count <= 0) return null;
  const more = count - others.length;
  return `Same as ${others.join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
};

const hops: Describe = (d, path) =>
  Array.isArray(d.hops) ? d.hops.map(path).filter(Boolean).join(" → ") : null;

const words: Describe = (d) =>
  d.wordCount != null ? `${num(d.wordCount)} words` : null;

const httpStatus: Describe = (d) =>
  d.statusCode != null ? `HTTP ${plain(d.statusCode)}` : null;

const crawlStop: Describe = (d) =>
  d.urlsNotCrawled != null
    ? `${num(d.pagesCrawled)} pages crawled, ${num(d.urlsNotCrawled)} found but not crawled`
    : null;

const DESCRIBE: Record<string, Describe> = {
  "title-too-long": textLength,
  "title-too-short": textLength,
  "meta-description-too-long": textLength,
  "meta-description-too-short": textLength,
  "duplicate-title": duplicates,
  "duplicate-meta-description": duplicates,
  "duplicate-content": duplicates,
  "redirect-chain": hops,
  "redirect-loop": hops,
  "thin-content": words,
  "javascript-rendering-suspected": words,
  "server-error": httpStatus,
  "broken-page": httpStatus,
  "blocked-page": httpStatus,
  "rate-limited-page": httpStatus,
  "crawl-page-limit": crawlStop,
  "crawl-rate-limited": crawlStop,
  "crawl-time-limit": crawlStop,
  "crawl-credits-exhausted": crawlStop,
  "broken-internal-link": (d, path) =>
    `Links to ${path(d.targetUrl) ?? "a page"}${d.targetStatus ? ` (${plain(d.targetStatus)})` : ""}`,
  "slow-response": (d) =>
    d.responseTimeMs != null ? `Answered in ${num(d.responseTimeMs)} ms` : null,
  "images-missing-alt": (d) =>
    d.imagesMissingAlt != null
      ? `${num(d.imagesMissingAlt)} of ${num(d.imagesTotal)} images have no alt text`
      : null,
  "multiple-h1": (d) =>
    d.h1Count != null ? `${num(d.h1Count)} H1 headings` : null,
  "deep-page": (d) =>
    d.crawlDepth != null
      ? `${num(d.crawlDepth)} clicks from the start page`
      : null,
  "canonicalized-page": (d, path) =>
    d.canonicalUrl ? `Canonical: ${path(d.canonicalUrl)}` : null,
  "canonical-conflict": (d, path) =>
    `HTML says ${path(d.htmlCanonical)}, the header says ${path(d.headerCanonical)}`,
  "noindex-page": (d) =>
    [
      str(d.robotsMeta) ? `robots meta: ${str(d.robotsMeta)}` : null,
      str(d.xRobotsTag) ? `X-Robots-Tag: ${str(d.xRobotsTag)}` : null,
    ]
      .filter(Boolean)
      .join(" · ") || null,
};

/**
 * One readable line for an issue on a page: the flagged text and its length,
 * the broken link and its status, the redirect hops. Unknown details fall
 * back to "key: value".
 */
export function describeIssue(
  issueType: string,
  detailsJson: string | null,
  canonicalHost: string,
): string | null {
  const d = parseDetails(detailsJson);
  const path = (value: unknown) =>
    typeof value === "string" ? displayPath(value, canonicalHost) : null;
  const describe = DESCRIBE[issueType];
  if (describe) return describe(d, path);
  const entries = Object.entries(d).filter(
    ([, value]) => value !== null && value !== undefined,
  );
  if (entries.length === 0) return null;
  return entries
    .map(
      ([key, value]) =>
        `${key}: ${Array.isArray(value) ? value.map(plain).join(" → ") : plain(value)}`,
    )
    .join(" · ");
}
