import installerSkill from "../../../../.agents/skills/setup-openseo/SKILL.md?raw";
import updatePrompt from "./agentUpdatePrompt.md?raw";

export const agentUpdatePrompt = updatePrompt.trim();

// The copyable installer and internal skill share one source of truth.
export function getAgentSetupPrompt(origin: string) {
  const instructions = installerSkill
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "")
    .trim();
  // The app and its docs share yummyseo.com: only the instance's own pages
  // (the MCP server, Settings) follow the instance; docs links stay public.
  return instructions.replace(
    /https:\/\/yummyseo\.com(?=\/(?:mcp|settings)\b)/g,
    origin,
  );
}
