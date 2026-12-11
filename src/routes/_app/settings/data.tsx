import { createFileRoute, notFound } from "@tanstack/react-router";
import { SeoDataSettings } from "@/client/features/seo-data/SeoDataSettings";
import { pageHead } from "@/client/lib/pageHead";
import { isEveryAppClientAuthMode } from "@/lib/auth-mode";

// Behind Every App the gateway holds the DataForSEO key, so there is nothing
// to set here.
export const Route = createFileRoute("/_app/settings/data")({
  beforeLoad: () => {
    if (isEveryAppClientAuthMode()) throw notFound();
  },
  head: () => pageHead("SEO data"),
  component: SeoDataSettings,
});
