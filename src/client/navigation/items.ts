import {
  BookmarkSimpleIcon,
  TerminalWindowIcon,
  BrainIcon,
  ChartLineIcon,
  ClipboardTextIcon,
  FileTextIcon,
  GlobeIcon,
  SquaresFourIcon,
  LinkIcon,
  MapPinIcon,
  ChatCenteredIcon,
  MagnifyingGlassIcon,
  TrendUpIcon,
} from "@phosphor-icons/react";
import { linkOptions } from "@tanstack/react-router";
import { GoogleGlyphMuted } from "@/client/features/gsc/GoogleGlyph";
import { LAUNCHED, type LaunchFeature } from "@/shared/launch";

const projectNavItems = [
  {
    to: "/p/$projectId" as const,
    feature: "dashboard" as LaunchFeature,
    label: "Dashboard",
    icon: SquaresFourIcon,
    // Without exact matching, the index path is a prefix of every project
    // route and the Dashboard item would render active everywhere.
    activeOptions: { exact: true, includeSearch: false },
  },
  {
    to: "/p/$projectId/keywords" as const,
    feature: "keywordResearch" as LaunchFeature,
    label: "Keyword Research",
    icon: MagnifyingGlassIcon,
  },
  {
    to: "/p/$projectId/saved" as const,
    feature: "savedKeywords" as LaunchFeature,
    label: "Saved Keywords",
    icon: BookmarkSimpleIcon,
  },
  {
    to: "/p/$projectId/rank-tracking" as const,
    feature: "rankTracking" as LaunchFeature,
    label: "Rank Tracking",
    icon: TrendUpIcon,
  },
  {
    to: "/p/$projectId/local-seo" as const,
    feature: "localSeo" as LaunchFeature,
    label: "Local SEO",
    icon: MapPinIcon,
  },
  {
    to: "/p/$projectId/search-performance" as const,
    feature: "gscInsights" as LaunchFeature,
    label: "GSC Insights",
    icon: GoogleGlyphMuted,
  },
  {
    to: "/p/$projectId/domain" as const,
    feature: "domainOverview" as LaunchFeature,
    label: "Domain Overview",
    icon: GlobeIcon,
  },
  {
    to: "/p/$projectId/backlinks" as const,
    feature: "backlinks" as LaunchFeature,
    label: "Backlinks",
    icon: LinkIcon,
  },
  {
    to: "/p/$projectId/audit" as const,
    feature: "siteAudit" as LaunchFeature,
    label: "Site Audit",
    icon: ClipboardTextIcon,
  },
  {
    to: "/p/$projectId/ai-visibility" as const,
    feature: "promptTracking" as LaunchFeature,
    label: "Prompt Tracking",
    icon: ChartLineIcon,
    activeOptions: { exact: true, includeSearch: false },
  },
  {
    to: "/p/$projectId/ai-visibility/research" as const,
    feature: "promptResearch" as LaunchFeature,
    label: "Prompt Research",
    icon: MagnifyingGlassIcon,
  },
  {
    to: "/p/$projectId/prompt-explorer" as const,
    feature: "promptExplorer" as LaunchFeature,
    label: "Prompt Explorer",
    icon: ChatCenteredIcon,
  },
  {
    to: "/p/$projectId/reports" as const,
    feature: "reports" as LaunchFeature,
    label: "Reports",
    icon: FileTextIcon,
  },
  {
    to: "/p/$projectId/context" as const,
    feature: "context" as LaunchFeature,
    label: "Context",
    icon: BrainIcon,
  },
] as const;

// Project-independent. Rendered inside the project "AI Tools" group when a project
// is selected, and on its own (connectNavGroup) when none is.
const aiNavItem = linkOptions({
  to: "/ai" as const,
  label: "Agent setup",
  icon: TerminalWindowIcon,
});

// Shown only when no project is selected; with a project, Agent setup lives in
// the "AI Tools" group below.
export const connectNavGroup = {
  label: "AI Tools",
  items: LAUNCHED.agentSetup ? [aiNavItem] : [],
};

function getProjectNavItems(projectId: string) {
  return linkOptions(
    projectNavItems.map((item) => ({
      ...item,
      params: { projectId },
      search: {},
    })),
  );
}

// Grouped by scope: "My Site" is the project's own domain (tracked data),
// "Research" is point-at-anything lookup tools.
export function getProjectNavGroups(projectId: string) {
  const all = getProjectNavItems(projectId);
  const byPath = (path: (typeof projectNavItems)[number]["to"]) =>
    all.find((i) => i.to === path)!;

  const groups = [
    {
      label: "Overview",
      items: [byPath("/p/$projectId")],
    },
    {
      label: "Research",
      items: [
        byPath("/p/$projectId/keywords"),
        byPath("/p/$projectId/domain"),
        byPath("/p/$projectId/backlinks"),
      ],
    },
    {
      label: "AI Visibility",
      items: [
        byPath("/p/$projectId/ai-visibility/research"),
        byPath("/p/$projectId/prompt-explorer"),
        byPath("/p/$projectId/ai-visibility"),
      ],
    },
    {
      label: "My Site",
      items: [
        byPath("/p/$projectId/search-performance"),
        byPath("/p/$projectId/rank-tracking"),
        byPath("/p/$projectId/local-seo"),
        byPath("/p/$projectId/saved"),
        byPath("/p/$projectId/audit"),
      ],
    },
    {
      label: "AI Tools",
      items: [
        byPath("/p/$projectId/reports"),
        byPath("/p/$projectId/context"),
        ...(LAUNCHED.agentSetup ? [aiNavItem] : []),
      ],
    },
  ];
  // Features not launched yet leave the sidebar (src/shared/launch.ts), and
  // a group with nothing left goes with them.
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => !("feature" in item) || LAUNCHED[item.feature],
      ),
    }))
    .filter((group) => group.items.length > 0);
}
