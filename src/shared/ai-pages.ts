/**
 * AI pages: what hosted YummySEO sells for its audit AI. An organization
 * buys a pack once through Stripe Checkout and spends its pages on AI runs
 * (aiRunPages in audit-ai-report.ts says how many a run takes). Pages never
 * expire, and every account starts with none. The packs are defined here
 * only: checkout, the webhook that adds the pages, and every page that
 * shows a price read them from this list.
 */
export const PAGE_PACKS = [
  { id: "pages_300", priceUsd: 1, pages: 300 },
  { id: "pages_1000", priceUsd: 3, pages: 1_000 },
  { id: "pages_2300", priceUsd: 6, pages: 2_300 },
] as const;

type PagePack = (typeof PAGE_PACKS)[number];
export type PagePackId = PagePack["id"];

/** The pack with this id, or undefined for one that isn't sold. */
export function findPagePack(id: string): PagePack | undefined {
  return PAGE_PACKS.find((pack) => pack.id === id);
}

/** A count of pages as people read it, for example "1 page", "1,000 pages". */
export function pagesText(pages: number) {
  return `${pages.toLocaleString("en-US")} ${pages === 1 ? "page" : "pages"}`;
}

/** A count of AI pages, told apart from a site's pages: "175 AI pages". */
export function aiPagesText(pages: number) {
  return `${pages.toLocaleString("en-US")} AI ${pages === 1 ? "page" : "pages"}`;
}
