/**
 * The judgment of the repo's seo-audit skill (.agents/skills/seo-audit), for
 * the audit's own AI calls. The skill is written for an agent with tools
 * (live search checks, keyword data, reports); these calls see only the
 * crawl data or a page's text, so they take the skill's sections on what to
 * look for and how to weigh it. The file is read at build time, as SAM reads
 * the skills, so the prompts follow every edit to the skill. A section that
 * is renamed or removed fails at load, never silently.
 */
const files = import.meta.glob<string>("/.agents/skills/seo-audit/SKILL.md", {
  query: "?raw",
  import: "default",
  eager: true,
});
const skill = Object.values(files)[0] ?? "";

const SURFACE_NOTE = [
  "Apply the YummySEO SEO audit skill below. You run inside the app with no tools and no ranking, search demand or Search Console data: you see only the input.",
  "Use the skill's judgment on what to look for and how to weigh it. Skip any step that needs a tool, a live check, a shortlist file or a report.",
  "The output rules after the skill replace the skill's own report format.",
].join(" ");

/** One section of the skill, from its heading to the next of its level. */
function section(heading: string) {
  const start = skill.indexOf(`\n${heading}\n`);
  if (start < 0) {
    throw new Error(`The seo-audit skill has no "${heading}" section.`);
  }
  const level = heading.indexOf(" ");
  const body = skill.slice(start + heading.length + 2);
  const end = body.search(new RegExp(`\\n#{1,${level}} `));
  return `${heading}\n${(end < 0 ? body : body.slice(0, end)).trim()}`;
}

/** The surface note and the named sections, ready for a system prompt. */
export function seoAuditSkillGuidance(headings: readonly string[]) {
  return [
    SURFACE_NOTE,
    "--- seo-audit skill ---",
    ...headings.map(section),
    "--- end of skill ---",
  ].join("\n\n");
}
