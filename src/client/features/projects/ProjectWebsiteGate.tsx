import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { projectsQueryOptions } from "@/client/features/projects/projectQueries";
import { ProjectWebsiteSetup } from "@/client/features/projects/ProjectWebsiteSetup";
import { QueryError } from "@/client/components/QueryState";

export function ProjectWebsiteGate({
  projectId,
  children,
}: {
  projectId: string;
  children: ReactNode;
}) {
  const query = useQuery({
    ...projectsQueryOptions(),
    // The setup screen's Copy prompt lets the user's own agent save the
    // website, so look again whenever they come back until it has one.
    refetchOnWindowFocus: (projects) =>
      projects.state.data?.find((row) => row.id === projectId)?.domain
        ? false
        : "always",
  });
  // Nothing while it loads: the page or the setup screen follows in a moment.
  if (query.isPending) return null;
  if (query.isError)
    return (
      <QueryError
        fallback="Couldn't load your project."
        error={query.error}
        onRetry={() => void query.refetch()}
        isRetrying={query.isFetching}
      />
    );
  const project = query.data.find((row) => row.id === projectId);
  if (!project) return null;
  if (project.domain) return children;
  return (
    <div className="grid min-h-[calc(100dvh-8rem)] place-items-center">
      <ProjectWebsiteSetup projectId={projectId} />
    </div>
  );
}
