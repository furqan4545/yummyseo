// The setup guides' ids, apart from their content so that a page linking to
// a guide doesn't load every guide.
const GUIDE_IDS = [
  "dataforseo-api-key",
  "google-search-console",
  "google-analytics",
  "google-maps",
  "openrouter-api-key",
  "ai-agent",
  "indexnow",
  "shopify",
] as const;

export type GuideId = (typeof GUIDE_IDS)[number];

/** Link props for a guide: `<Link {...guideLink("google-maps")}>`. */
export function guideLink(id: GuideId) {
  return { to: "/help/$guideId", params: { guideId: id } } as const;
}
