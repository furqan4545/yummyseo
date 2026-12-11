import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { WorkspacePage } from "@/client/features/settings/optic/layout";
import { GuideStatus } from "@/client/features/help/guides/GuideParts";
import { findGuide } from "@/client/features/help/guides/registry";
import {
  setupGuideStatusQueryOptions,
  unknownSetupGuideStatus,
} from "@/client/features/help/guides/setupGuideStatusQuery";
import { pageHead } from "@/client/lib/pageHead";
import { queryClient } from "@/client/tanstack-db/queryClient";

export const Route = createFileRoute("/_app/help/$guideId")({
  // The loader fills the module-scoped query client, so keep it out of server
  // requests: one worker isolate must not cache another account's status.
  ssr: false,
  // The status decides which parts open folded, so it loads before the page
  // draws rather than folding them under the reader. If it fails, the guide
  // still opens, with every part unfolded.
  loader: async ({ params }) => {
    const guide = findGuide(params.guideId);
    if (!guide) throw notFound();
    await queryClient
      .ensureQueryData(setupGuideStatusQueryOptions())
      .catch(() => undefined);
    return { title: guide.title };
  },
  head: ({ loaderData }) => pageHead(loaderData?.title ?? "Setup guide"),
  component: GuidePage,
});

function GuidePage() {
  const { guideId } = Route.useParams();
  const { data: status } = useQuery(setupGuideStatusQueryOptions());
  const guide = findGuide(guideId);
  if (!guide) return null;
  const { Content } = guide;
  return (
    <WorkspacePage
      title={guide.title}
      description={guide.summary}
      parent={
        <Link className="o-crumb-link" to="/help">
          Setup guides
        </Link>
      }
      actions={status ? <GuideStatus done={guide.done(status)} /> : null}
    >
      <Content status={status ?? unknownSetupGuideStatus()} />
    </WorkspacePage>
  );
}
