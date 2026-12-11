import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { projectsQueryOptions } from "@/client/features/projects/projectQueries";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { getLastProjectId } from "@/client/lib/active-project";
import {
  getErrorCode,
  UNEXPECTED_ERROR_MESSAGE,
} from "@/client/lib/error-messages";
import { AuthErrorCard } from "@/client/components/AuthErrorCard";
import { QueryError } from "@/client/components/QueryState";
import { DashboardSkeleton } from "@/client/features/dashboard/DashboardPage";
import { StatusScreen } from "@/client/components/StatusScreen";
import { SUBSCRIBE_ROUTE } from "@/shared/billing";
import { FREE_AUDIT_HEAD } from "@/client/features/auth/FreeAuditPage";
import { isHostedClientAuthMode } from "@/lib/auth-mode";

export const Route = createFileRoute("/_app/")({
  // Hosted, this is yummyseo.com's home page: the free site audit
  // (FreeAuditPage), with what search results and shared links show. A
  // self-hosted app keeps the plain title.
  head: () => (isHostedClientAuthMode() ? homeHead() : {}),
  component: IndexRedirect,
});

function homeHead() {
  const title = "Free SEO site audit - YummySEO";
  const description = `${FREE_AUDIT_HEAD.title}: ${FREE_AUDIT_HEAD.description.charAt(0).toLowerCase()}${FREE_AUDIT_HEAD.description.slice(1)}`;
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://yummyseo.com/" },
      { property: "og:site_name", content: "YummySEO" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:image", content: "https://yummyseo.com/og.png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      {
        property: "og:image:alt",
        content: "YummySEO: let Google and AI find and recommend your site.",
      },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}

function IndexRedirect() {
  const navigate = useNavigate();

  // Open the remembered project at once instead of waiting on the project
  // list. localStorage is untrusted, but the project layout checks access and,
  // if the id isn't one of the org's projects, clears it and sends the user
  // back here to fall back to the list.
  const lastProjectId = getLastProjectId();
  const { data, error, isError, isFetching, refetch } = useQuery({
    ...projectsQueryOptions(),
    retry: false,
  });

  useEffect(() => {
    // getProjects returns at least one project, except to a member with none
    // picked.
    const projectId = lastProjectId ?? data?.[0]?.id;
    if (!projectId) return;
    void navigate({
      to: "/p/$projectId",
      params: { projectId },
      replace: true,
    });
  }, [lastProjectId, data, navigate]);

  useEffect(() => {
    if (getErrorCode(error) !== "PAYMENT_REQUIRED") {
      return;
    }

    void navigate({ href: SUBSCRIBE_ROUTE, replace: true });
  }, [error, navigate]);

  if (isError) {
    const errorCode = getErrorCode(error);

    if (errorCode === "PAYMENT_REQUIRED") {
      return (
        <StatusScreen
          pending
          description="Redirecting you to billing so you can start a hosted subscription."
        />
      );
    }

    return (
      <AuthErrorCard
        error={error}
        onRetry={() => void refetch()}
        fallback={
          <StatusScreen>
            <QueryError
              error={error}
              fallback={UNEXPECTED_ERROR_MESSAGE}
              onRetry={() => void refetch()}
              isRetrying={isFetching}
            />
          </StatusScreen>
        }
      />
    );
  }

  if (data?.length === 0 && !lastProjectId) {
    return (
      <StatusScreen
        title="No projects yet"
        description="You don't have access to any projects in this organization. Ask an admin to add you to one."
      />
    );
  }

  // The dashboard's own skeleton, so opening it changes nothing on screen.
  return <DashboardSkeleton />;
}
