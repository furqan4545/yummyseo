import { describe, expect, it } from "vitest";
import { markPage, type ProblemPage } from "./audit-page-marks";

const page = (overrides: Partial<ProblemPage>): ProblemPage => ({
  url: "https://example.com/pricing",
  title: "Pricing",
  metaDescription: "Plans and prices.",
  statusCode: 200,
  fetchClass: "ok",
  issues: [],
  ...overrides,
});

describe("markPage", () => {
  it("marks the part of a long title Google cuts off, in yellow", () => {
    const title = "A".repeat(72);
    const marks = markPage(
      page({
        title,
        issues: [
          {
            issueType: "title-too-long",
            severity: "info",
            detailsJson: JSON.stringify({ length: 72, max: 60 }),
          },
        ],
      }),
      "example.com",
    );

    expect(marks.title).toMatchObject({ cutAt: 60, tone: "yellow" });
    expect(marks.tone).toBe("yellow");
    expect(marks.rows).toEqual([]);
  });

  it("shows a missing title in red and groups other problems by type", () => {
    const marks = markPage(
      page({
        title: "",
        issues: [
          {
            issueType: "missing-title",
            severity: "critical",
            detailsJson: null,
          },
          {
            issueType: "broken-internal-link",
            severity: "critical",
            detailsJson: JSON.stringify({
              targetUrl: "https://example.com/a",
              targetStatus: 404,
            }),
          },
          {
            issueType: "broken-internal-link",
            severity: "critical",
            detailsJson: JSON.stringify({
              targetUrl: "https://example.com/b",
              targetStatus: 404,
            }),
          },
          { issueType: "missing-h1", severity: "warning", detailsJson: null },
        ],
      }),
      "example.com",
    );

    expect(marks.tone).toBe("red");
    expect(marks.title).toMatchObject({ missing: true, tone: "red" });
    expect(
      marks.rows.map((row) => [row.issueType, row.tone, row.count]),
    ).toEqual([
      ["broken-internal-link", "red", 2],
      ["missing-h1", "yellow", 1],
    ]);
    expect(marks.rows[0]?.details).toEqual([
      "Links to /a (404)",
      "Links to /b (404)",
    ]);
  });
});
