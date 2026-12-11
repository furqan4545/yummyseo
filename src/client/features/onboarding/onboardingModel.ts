import { queryOptions } from "@tanstack/react-query";
import { getOnboardingAnswers } from "@/serverFunctions/onboarding";
import { LAUNCHED } from "@/shared/launch";

// Keep website and search_console first: Google's OAuth return lands on the
// Search Console step by its index in the URL. Agent setup is last so leaving
// to paste the prompt into an agent doesn't skip a step.
const ALL_ONBOARDING_STEPS = [
  "website",
  "search_console",
  "analytics",
  "agent_setup",
] as const;

export type OnboardingStep = (typeof ALL_ONBOARDING_STEPS)[number];

/** The steps for features that are launched (src/shared/launch.ts). */
export const ONBOARDING_STEPS: readonly OnboardingStep[] =
  ALL_ONBOARDING_STEPS.filter((step) =>
    step === "search_console"
      ? LAUNCHED.gscInsights
      : step === "agent_setup"
        ? LAUNCHED.agentSetup
        : true,
  );
export const ONBOARDING_LAST_STEP = ONBOARDING_STEPS.length - 1;

export const onboardingAnswersQueryOptions = () =>
  queryOptions({
    queryKey: ["onboardingAnswers"],
    queryFn: () => getOnboardingAnswers(),
  });
