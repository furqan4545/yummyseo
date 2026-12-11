/**
 * Fixed rules that turn a crawled page and its issues into what the visual
 * report marks: the part of a title or description Google cuts off, one
 * that's missing, and every other problem as a line. Red for critical
 * issues and pages that didn't load, yellow for everything else. No AI is
 * involved: the same page always gets the same marks.
 */
import { sortBy } from "remeda";
import { z } from "zod";
import { describeIssue } from "@/shared/audit-issue-details";
import { getIssueDescriptor } from "@/shared/audit-issues";

/** How many of the worst pages the visual report shows. */
export const PROBLEM_PAGES_LIMIT = 12;

export type MarkTone = "red" | "yellow";

export type ProblemPage = {
  url: string;
  title: string | null;
  metaDescription: string | null;
  statusCode: number | null;
  fetchClass: string;
  issues: { issueType: string; severity: string; detailsJson: string | null }[];
};

export type MarkedText = {
  text: string;
  missing: boolean;
  /** Where Google stops showing the text; what follows is marked. */
  cutAt: number | null;
  /** The whole text is the problem: too short, or used on other pages. */
  whole: boolean;
  tone: MarkTone | null;
  notes: string[];
};

export type ProblemRow = {
  issueType: string;
  tone: MarkTone;
  label: string;
  count: number;
  /** Up to three of its details: the broken link, the response time. */
  details: string[];
};

export type PageMarks = {
  tone: MarkTone;
  title: MarkedText;
  description: MarkedText;
  rows: ProblemRow[];
};

const toneOf = (severity: string): MarkTone =>
  severity === "critical" ? "red" : "yellow";

const worst = (a: MarkTone | null, b: MarkTone): MarkTone =>
  a === "red" || b === "red" ? "red" : "yellow";

type Field = "title" | "description";
type Kind = "missing" | "long" | "short" | "duplicate";

/** Issues that are about the title or description, shown on the text. */
const TEXT_RULES: Record<string, { field: Field; kind: Kind }> = {
  "missing-title": { field: "title", kind: "missing" },
  "title-too-long": { field: "title", kind: "long" },
  "title-too-short": { field: "title", kind: "short" },
  "duplicate-title": { field: "title", kind: "duplicate" },
  "missing-meta-description": { field: "description", kind: "missing" },
  "meta-description-too-long": { field: "description", kind: "long" },
  "meta-description-too-short": { field: "description", kind: "short" },
  "duplicate-meta-description": { field: "description", kind: "duplicate" },
};

const detailsSchema = z.record(z.string(), z.unknown());

function readDetails(detailsJson: string | null): Record<string, unknown> {
  if (!detailsJson) return {};
  try {
    const parsed = detailsSchema.safeParse(JSON.parse(detailsJson));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

/** Critical first, then warnings, then notices. */
const SEVERITY_RANK: Record<string, number> = {
  critical: 0,
  warning: 1,
  info: 2,
};
const rankOf = (severity: string) => SEVERITY_RANK[severity] ?? 3;

const numberOr = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

function textNote(
  field: Field,
  kind: Kind,
  text: string,
  details: Record<string, unknown>,
  duplicateOf: string | null,
) {
  const name = field === "title" ? "title" : "description";
  const length = numberOr(details.length, text.length);
  switch (kind) {
    case "missing":
      return field === "title"
        ? "No title. Google writes its own from the page."
        : "No description. Google picks a line from the page instead.";
    case "long":
      return `${length} characters. Google shows about ${numberOr(details.max, length)}; the rest is cut off.`;
    case "short":
      return `Only ${length} characters. Use at least ${numberOr(details.min, length)}.`;
    case "duplicate":
      return duplicateOf
        ? `The same ${name} is on other pages. ${duplicateOf}.`
        : `The same ${name} is on other pages.`;
  }
}

/**
 * What the visual report marks on one page. `canonicalHost` shortens the
 * URLs named in a problem's details to paths.
 */
export function markPage(page: ProblemPage, canonicalHost: string): PageMarks {
  const text = {
    title: (page.title ?? "").trim(),
    description: (page.metaDescription ?? "").trim(),
  };
  const marked: Record<Field, MarkedText> = {
    title: {
      text: text.title,
      missing: false,
      cutAt: null,
      whole: false,
      tone: null,
      notes: [],
    },
    description: {
      text: text.description,
      missing: false,
      cutAt: null,
      whole: false,
      tone: null,
      notes: [],
    },
  };
  const rows = new Map<string, ProblemRow>();
  let pageTone: MarkTone | null = null;

  const issues = sortBy(page.issues, (issue) => rankOf(issue.severity));
  for (const issue of issues) {
    const tone = toneOf(issue.severity);
    pageTone = worst(pageTone, tone);
    const rule = TEXT_RULES[issue.issueType];
    if (rule) {
      const target = marked[rule.field];
      const details = readDetails(issue.detailsJson);
      target.tone = worst(target.tone, tone);
      if (rule.kind === "missing" || !target.text) target.missing = true;
      if (rule.kind === "long") {
        const max = numberOr(details.max, 0);
        if (max > 0 && target.text.length > max) target.cutAt = max;
      }
      if (rule.kind === "short" || rule.kind === "duplicate") {
        target.whole = true;
      }
      const duplicateOf =
        rule.kind === "duplicate"
          ? describeIssue(issue.issueType, issue.detailsJson, canonicalHost)
          : null;
      target.notes.push(
        textNote(rule.field, rule.kind, target.text, details, duplicateOf),
      );
      continue;
    }
    const row = rows.get(issue.issueType);
    const detail = describeIssue(
      issue.issueType,
      issue.detailsJson,
      canonicalHost,
    );
    if (row) {
      row.count += 1;
      if (detail && row.details.length < 3) row.details.push(detail);
    } else {
      rows.set(issue.issueType, {
        issueType: issue.issueType,
        tone,
        label: getIssueDescriptor(issue.issueType)?.title ?? issue.issueType,
        count: 1,
        details: detail ? [detail] : [],
      });
    }
  }

  // A page that didn't load has no page issues of its own to say so.
  const failed =
    page.fetchClass === "error" ||
    (page.statusCode !== null && page.statusCode >= 400);
  if (failed && rows.size === 0 && issues.length === 0) {
    rows.set("not-loaded", {
      issueType: "not-loaded",
      tone: "red",
      label: "Page didn't load",
      count: 1,
      details: page.statusCode ? [`HTTP ${page.statusCode}`] : [],
    });
  }
  if (failed) pageTone = "red";

  return {
    tone: pageTone ?? "yellow",
    title: marked.title,
    description: marked.description,
    rows: [...rows.values()],
  };
}
