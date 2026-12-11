import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SparkleIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { CopyButton, Panel } from "@/client/components/optic";
import { WebsiteResearchProgress } from "./WebsiteResearchProgress";
import { Input } from "@/client/components/ui/input";
import { Field, FieldLabel } from "@/client/components/ui/field";
import { Note } from "@/client/features/settings/optic/layout";
import { InsufficientCreditsError } from "@/client/features/billing/InsufficientCreditsError";
import { getErrorCode } from "@/client/lib/error-messages";
import { isEveryAppClientAuthMode } from "@/lib/auth-mode";
import { projectsQueryOptions } from "@/client/features/projects/projectQueries";
import { projectContextQueryKey } from "@/client/features/projects/project-context/shared";
import { getProjectContext } from "@/serverFunctions/projectContext";
import { WebsiteSetupReview } from "@/client/features/projects/WebsiteSetupReview";
import { setupPrompt } from "@/client/features/ai-visibility/agentPrompts";
import {
  researchProjectWebsite,
  saveProjectWebsiteSetup,
} from "@/serverFunctions/projectWebsite";
import type {
  WebsiteResearch,
  SaveProjectWebsiteSetup,
} from "@/types/schemas/projectWebsite";

export function ProjectWebsiteSetup({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const [website, setWebsite] = useState("");
  const [research, setResearch] = useState<WebsiteResearch | null>(null);
  // Saved context decides which research steps run.
  const context = useQuery({
    queryKey: projectContextQueryKey(projectId),
    queryFn: () => getProjectContext({ data: { projectId } }),
  });
  const researchMutation = useMutation({
    mutationFn: () => researchProjectWebsite({ data: { projectId, website } }),
    onSuccess: setResearch,
  });
  // The free path: the user's own AI researches the site and saves the setup.
  const copySetupPrompt = async () => {
    const project = (
      await queryClient.ensureQueryData(projectsQueryOptions())
    ).find((row) => row.id === projectId);
    if (!project) throw new Error("Project not found");
    return setupPrompt({
      projectId,
      website: website.trim() || null,
      market: project,
      mcpUrl: `${window.location.origin}/mcp`,
    });
  };
  const saveMutation = useMutation({
    mutationFn: (accepted: Omit<SaveProjectWebsiteSetup, "projectId">) =>
      saveProjectWebsiteSetup({ data: { ...accepted, projectId } }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: projectsQueryOptions().queryKey,
        }),
        queryClient.invalidateQueries({
          queryKey: ["projectAccess", projectId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["projectContext", projectId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["aiVisibility", projectId],
        }),
      ]);
      toast.success("Project context saved");
    },
  });
  if (research)
    return (
      <WebsiteSetupReview
        projectId={projectId}
        research={research}
        saving={saveMutation.isPending}
        error={saveMutation.isError}
        onSave={(accepted) => saveMutation.mutate(accepted)}
        onBack={() => {
          setResearch(null);
          saveMutation.reset();
        }}
      />
    );
  if (researchMutation.isPending)
    return (
      <WebsiteResearchProgress
        missingOverview={
          !context.data?.sections.some(
            (section) => section.key === "business_overview",
          )
        }
        missingCompetitors={!context.data?.competitors.length}
      />
    );
  return (
    <Panel as="div" className="o-setup">
      <form
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          researchMutation.mutate();
        }}
      >
        <div>
          <span className="o-setup-ic">
            <SparkleIcon aria-hidden />
          </span>
          <h1 className="o-setup-title">Set up AI visibility</h1>
          <p className="o-setup-lede">
            We’ll research your brand and find the most relevant topics to
            monitor.
          </p>
        </div>
        <Field>
          <FieldLabel htmlFor="project-website">Website URL</FieldLabel>
          <Input
            id="project-website"
            inputMode="url"
            autoComplete="url"
            placeholder="Enter your website URL"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
            required
          />
        </Field>
        {getErrorCode(researchMutation.error) === "INSUFFICIENT_CREDITS" ? (
          <InsufficientCreditsError title="We couldn’t research this website" />
        ) : (
          researchMutation.isError && (
            <Note tone="bad">
              We couldn’t research this website. Check the URL and provider
              settings, then try again.
            </Note>
          )
        )}
        <div className="space-y-3">
          <button
            type="submit"
            disabled={!website.trim()}
            className="o-btn o-btn-primary o-lg w-full"
          >
            Start research
          </button>
          <p className="o-setup-hint">
            {isEveryAppClientAuthMode()
              ? "Research and a first run of your prompts use the DataForSEO and OpenRouter keys on your Every App gateway."
              : "Research and a first run of your prompts use a small amount of usage credits."}
          </p>
          <CopyButton
            value={copySetupPrompt}
            label="Copy prompt"
            successMessage="Prompt copied. Run it in your AI agent, then come back here."
            loadFailed="Couldn’t build the prompt. Try again."
            size="lg"
            className="mt-2 w-full"
          />
          <p className="o-setup-hint">
            Free in your own AI agent, like Claude or ChatGPT, with YummySEO’s
            MCP connected. It researches your site and saves the setup here.
          </p>
        </div>
      </form>
    </Panel>
  );
}
