import type { ComponentProps } from "react";
import { CopyButton } from "@/client/components/optic";

/**
 * Copies a prompt for an AI coding agent, built from the audit's issues. The
 * label names what it covers when more than one shows at once.
 */
export function CopyPromptButton({
  build,
  label = "Copy prompt",
  ...props
}: { build: () => Promise<string> } & Pick<
  ComponentProps<typeof CopyButton>,
  | "variant"
  | "size"
  | "className"
  | "title"
  | "ariaLabel"
  | "label"
  | "iconOnly"
>) {
  return (
    <CopyButton
      value={build}
      label={label}
      successMessage="Prompt copied"
      loadFailed="Couldn't load the issues for the prompt. Try again."
      {...props}
    />
  );
}
