import type { ComponentType } from "react";
import {
  isEveryAppClientAuthMode,
  isHostedClientAuthMode,
} from "@/lib/auth-mode";
import type { GuideId } from "@/client/features/help/guides/guideLinks";
import type { GuideProps } from "@/client/features/help/guides/GuideParts";
import { AiAgentGuide } from "@/client/features/help/guides/content/AiAgentGuide";
import { DataforseoGuide } from "@/client/features/help/guides/content/DataforseoGuide";
import { GoogleAnalyticsGuide } from "@/client/features/help/guides/content/GoogleAnalyticsGuide";
import { GoogleMapsGuide } from "@/client/features/help/guides/content/GoogleMapsGuide";
import { GoogleSearchConsoleGuide } from "@/client/features/help/guides/content/GoogleSearchConsoleGuide";
import { IndexNowGuide } from "@/client/features/help/guides/content/IndexNowGuide";
import { OpenRouterGuide } from "@/client/features/help/guides/content/OpenRouterGuide";
import { ShopifyGuide } from "@/client/features/help/guides/content/ShopifyGuide";
import type { SetupGuideStatus } from "@/serverFunctions/setupGuides";

type GuideGroup = "data" | "google" | "ai" | "site";

type Guide = {
  id: GuideId;
  group: GuideGroup;
  /** The hub's name for it: the thing that gets connected. */
  name: string;
  /** The guide page's title. */
  title: string;
  /** One line on what it unlocks, in the hub and under the title. */
  summary: string;
  /** Done or not; null where it's set per project or can't be checked. */
  done: (status: SetupGuideStatus) => boolean | null;
  /** Leave the guide out where nobody here can act on it. */
  hidden?: () => boolean;
  Content: ComponentType<GuideProps>;
};

export const GUIDE_GROUPS: { id: GuideGroup; title: string }[] = [
  { id: "data", title: "SEO data" },
  { id: "google", title: "Google" },
  { id: "ai", title: "AI" },
  { id: "site", title: "Your website" },
];

export const GUIDES: Guide[] = [
  {
    id: "dataforseo-api-key",
    group: "data",
    name: "DataForSEO",
    title: "Connect DataForSEO",
    summary:
      "Keyword research, SERPs, domain overview, backlinks, rank checks and AI visibility.",
    done: (status) => status.dataforseo,
    Content: DataforseoGuide,
  },
  {
    id: "google-search-console",
    group: "google",
    name: "Google Search Console",
    title: "Connect Google Search Console",
    summary: "Your real clicks, impressions and positions from Google.",
    // Members see a project's data through the admin's connection.
    done: (status) =>
      status.canManageIntegrations
        ? status.googleOAuth && status.searchConsoleConnected
        : null,
    Content: GoogleSearchConsoleGuide,
  },
  {
    id: "google-analytics",
    group: "google",
    name: "Google Analytics",
    title: "Connect Google Analytics",
    summary:
      "Organic sessions, active users and engagement on your project dashboard.",
    done: (status) =>
      status.canManageIntegrations
        ? status.googleOAuth && status.analyticsConnected
        : null,
    Content: GoogleAnalyticsGuide,
  },
  {
    id: "google-maps",
    group: "google",
    name: "Google Maps",
    title: "Add Google Maps to Local SEO",
    summary:
      "The map under Local SEO's ranking grid, in the app and in reports.",
    done: (status) => status.googleMaps,
    // The deployment's own key: only whoever runs it can add one. Every App
    // has no setting that carries it to YummySEO.
    hidden: () => isHostedClientAuthMode() || isEveryAppClientAuthMode(),
    Content: GoogleMapsGuide,
  },
  {
    id: "openrouter-api-key",
    group: "ai",
    name: "OpenRouter",
    title: "Connect OpenRouter",
    summary: "SAM, prompt suggestions and website research.",
    // Behind Every App the gateway binding counts even without a key in it.
    done: (status) => (isEveryAppClientAuthMode() ? null : status.openRouter),
    hidden: isHostedClientAuthMode,
    Content: OpenRouterGuide,
  },
  {
    id: "ai-agent",
    group: "ai",
    name: "Your AI agent",
    title: "Connect your AI agent",
    summary: "Use YummySEO from Claude Code, ChatGPT or any MCP client.",
    done: () => null,
    Content: AiAgentGuide,
  },
  {
    id: "indexnow",
    group: "site",
    name: "IndexNow",
    title: "Turn on IndexNow",
    summary: "Tell Bing about new and updated pages as soon as you publish.",
    done: () => null,
    Content: IndexNowGuide,
  },
  {
    id: "shopify",
    group: "site",
    name: "Shopify",
    title: "Let site audits into your Shopify store",
    summary: "Get the audit crawler past Shopify's bot protection.",
    done: () => null,
    Content: ShopifyGuide,
  },
];

export function findGuide(id: string) {
  return GUIDES.find((guide) => guide.id === id && !guide.hidden?.()) ?? null;
}
