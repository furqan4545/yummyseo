import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CaretRightIcon } from "@phosphor-icons/react";
import {
  Section,
  WorkspacePage,
} from "@/client/features/settings/optic/layout";
import { GuideStatus } from "@/client/features/help/guides/GuideParts";
import { GUIDE_GROUPS, GUIDES } from "@/client/features/help/guides/registry";
import { setupGuideStatusQueryOptions } from "@/client/features/help/guides/setupGuideStatusQuery";
import { pageHead } from "@/client/lib/pageHead";
import { queryClient } from "@/client/tanstack-db/queryClient";

export const Route = createFileRoute("/_app/help/")({
  head: () => pageHead("Setup guides"),
  // The loader fills the module-scoped query client, so keep it out of server
  // requests: one worker isolate must not cache another account's status.
  ssr: false,
  loader: () => {
    void queryClient.prefetchQuery(setupGuideStatusQueryOptions());
  },
  component: SetupGuidesPage,
});

function SetupGuidesPage() {
  const { data: status } = useQuery(setupGuideStatusQueryOptions());
  const guides = GUIDES.filter((guide) => !guide.hidden?.());
  return (
    <WorkspacePage
      title="Setup guides"
      description="Step by step, with screenshots, for everything YummySEO connects to. Each guide skips what's already done."
    >
      {GUIDE_GROUPS.map((group) => {
        const inGroup = guides.filter((guide) => guide.group === group.id);
        if (inGroup.length === 0) return null;
        return (
          <Section key={group.id} title={group.title} flush>
            <ul className="o-guide-list">
              {inGroup.map((guide) => (
                <li key={guide.id}>
                  <Link
                    className="o-guide-row"
                    to="/help/$guideId"
                    params={{ guideId: guide.id }}
                  >
                    <span className="o-guide-row-text">
                      <span className="o-guide-row-name">{guide.name}</span>
                      <span className="o-guide-row-desc">{guide.summary}</span>
                    </span>
                    {status ? <GuideStatus done={guide.done(status)} /> : null}
                    <CaretRightIcon aria-hidden className="o-guide-row-go" />
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        );
      })}
    </WorkspacePage>
  );
}
