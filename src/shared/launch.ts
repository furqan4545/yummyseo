/**
 * What YummySEO has launched. A feature that's off is hidden: its sidebar
 * item goes, its pages send people to Site Audit, and its MCP tools aren't
 * offered. Its code stays in place, built and tested, so launching it is one
 * line here. The order, and what each needs before it goes on:
 * docs/maintainers/launch-plan.md.
 */
export const LAUNCHED = {
  siteAudit: true,
  dashboard: false,
  keywordResearch: false,
  savedKeywords: false,
  rankTracking: false,
  localSeo: false,
  gscInsights: false,
  domainOverview: false,
  backlinks: false,
  promptTracking: false,
  promptResearch: false,
  promptExplorer: false,
  reports: false,
  context: false,
  assistant: false,
  agentSetup: false,
  // The sidebar's SEO data settings (a workspace's own DataForSEO key) and
  // Setup guides: both serve features that aren't launched yet.
  seoData: false,
  setupGuides: false,
  // Hosted billing through Autumn: plans, monthly and top-up credits,
  // auto-reload. Off, hosted sells AI pages through Stripe Checkout
  // (@/shared/ai-pages) and nothing on the way to them calls Autumn.
  plans: false,
  // Email and password sign-in and the "Create account" page. Off, hosted
  // signs people in with Google only (accounts come from Google sign-in).
  emailSignIn: false,
} as const satisfies Record<string, boolean>;

export type LaunchFeature = keyof typeof LAUNCHED;

/**
 * Each feature's pages, as the path after /p/$projectId. The first match
 * wins, so a page inside another's path comes first. Settings and the
 * audit always show.
 */
const PROJECT_PAGES: [prefix: string, feature: LaunchFeature][] = [
  ["/audit", "siteAudit"],
  ["/keywords", "keywordResearch"],
  ["/saved", "savedKeywords"],
  ["/rank-tracking", "rankTracking"],
  ["/local-seo", "localSeo"],
  ["/search-performance", "gscInsights"],
  ["/domain", "domainOverview"],
  ["/backlinks", "backlinks"],
  ["/ai-visibility/research", "promptResearch"],
  ["/ai-visibility", "promptTracking"],
  ["/prompt-explorer", "promptExplorer"],
  ["/brand-lookup", "promptExplorer"],
  ["/reports", "reports"],
  ["/context", "context"],
  ["/sam", "assistant"],
];

/**
 * The hidden feature a project page belongs to, or null when it shows.
 * `path` is the part after /p/$projectId: "" is the project's dashboard.
 */
export function hiddenFeatureAt(path: string): LaunchFeature | null {
  const trimmed = path.replace(/\/+$/, "");
  const feature =
    trimmed === ""
      ? "dashboard"
      : PROJECT_PAGES.find(
          ([prefix]) => trimmed === prefix || trimmed.startsWith(`${prefix}/`),
        )?.[1];
  return feature && !LAUNCHED[feature] ? feature : null;
}
