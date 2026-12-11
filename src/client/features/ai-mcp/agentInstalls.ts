import { ClaudeIcon, OpenAIIcon } from "./AgentIcons";

// newChatUrl opens a new chat with the prompt filled in. Neither link is
// documented by its chat app.
//
// href is the app's one-click listing (ChatGPT app, Claude connector
// directory). YummySEO isn't listed in either yet, and upstream's links
// installed open-seo's own hosted service, so both are null until it is.
export const ONE_CLICK_INSTALLS = [
  {
    agent: "chatgpt",
    name: "ChatGPT",
    href: null as string | null,
    newChatUrl: (prompt: string) =>
      `https://chatgpt.com/?q=${encodeURIComponent(prompt)}`,
    Icon: OpenAIIcon,
  },
  {
    agent: "claude",
    name: "Claude",
    href: null as string | null,
    newChatUrl: (prompt: string) =>
      `https://claude.ai/new?q=${encodeURIComponent(prompt)}`,
    Icon: ClaudeIcon,
  },
];

// The chat apps that have a one-click listing, for the "Add to" buttons.
export const LISTED_INSTALLS = ONE_CLICK_INSTALLS.flatMap(
  ({ href, ...rest }) => (href ? [{ ...rest, href }] : []),
);
