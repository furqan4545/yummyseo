import {
  LOCATION_OPTIONS,
  SERP_LANGUAGE_OPTIONS,
} from "@/shared/keyword-locations";

/*
 * The free path for YummySEO's AI jobs: the same work as the credits-billed
 * buttons beside them, as plain text for the user's own AI. They ask for what
 * the server's model is asked for (websiteResearch.ts, aiPromptSuggestions.ts),
 * like the site audit's fix prompts (audit/results/fixPrompt.ts).
 */

type Market = { locationCode: number; languageCode: string };

const languageName = (code: string) =>
  SERP_LANGUAGE_OPTIONS.find((language) => language.code === code)?.label ??
  code;

const countryName = (code: number) =>
  LOCATION_OPTIONS.find((option) => option.code === code)?.label ??
  "the project's country";

const marketName = ({ locationCode, languageCode }: Market) =>
  `market: ${countryName(locationCode)}; language: ${languageName(languageCode)}`;

/** Website research and setup, saved through YummySEO's MCP. */
export function setupPrompt(input: {
  projectId: string;
  /** The saved or typed website; null asks the agent to ask. */
  website: string | null;
  market: Market;
  mcpUrl: string;
}) {
  const project = `projectId "${input.projectId}"`;
  return [
    `Set up AI visibility tracking in YummySEO for ${input.website ?? "my website (ask me for its URL)"}. YummySEO checks whether ChatGPT, Claude, Gemini and Perplexity mention or cite the business.`,
    "",
    `You need YummySEO's MCP tools. If you don't have them, stop and tell me to add ${input.mcpUrl} as an MCP server (https://yummyseo.com/docs/mcp).`,
    "Do the research yourself. Don't call research_project_website or complete_ai_research_setup: they run YummySEO's own AI on paid credits.",
    "",
    `1. Call get_project_context with ${project}. Keep anything already saved: never rewrite or replace it.`,
    "2. Read the website's pages and draft only what's missing:",
    "   - name: the short name people use for this business in writing, as its website writes it, without legal suffixes (Inc, GmbH) or market labels.",
    "   - domain: the website's domain.",
    "   - overview: what the business sells, who buys it, and where. Only facts from the website.",
    "   - competitors: up to 5 businesses that sell competing products or services to the same customers, each with a note under 180 characters. Read each one's website to check. Directories, publishers, review sites and customers aren't competitors.",
    `   - suggestedTopics: 5 products, services or use cases the business offers, most important first. Name each with the 1 to 3 word term buyers search for. Give each exactly 5 questions a buyer would ask an AI assistant when finding or comparing them (${marketName(input.market)}). Don't put the brand into neutral questions.`,
    "   - suggestedKeywords: up to 15 more 1 to 3 word terms, different from the topic names, for its other products, services, use cases and categories.",
    "3. Show me the draft and wait for my changes or OK. Don't invent facts, domains or sources.",
    `4. Save it with save_project_website_setup (${project}). Tell me first that saving starts weekly AI tracking of the first three topics, with the first paid check about a week later.`,
    "5. Tell me when it's saved, so I can go back to YummySEO.",
  ].join("\n");
}

/** Questions to track for one topic, written back into the prompt fields. */
export function trackingPromptsPrompt(input: {
  brand: string;
  domain: string | null;
  overview: string | null;
  competitors: string[];
  market: Market;
  /** Empty asks for a new topic, named on the answer's first line. */
  topic: string;
  topics: string[];
  exclude: string[];
  count: number;
}) {
  const language = languageName(input.market.languageCode);
  const topic = input.topic.trim();
  return [
    `Write ${input.count} questions a buyer would ask an AI assistant (ChatGPT, Claude, Gemini or Perplexity) when finding or comparing what this business offers. I'll track whether the answers mention or cite it.`,
    "",
    `Business: ${input.brand}${input.domain ? ` (${input.domain})` : ""}`,
    ...(input.overview ? [`What it does: ${input.overview}`] : []),
    ...(input.competitors.length
      ? [`Competitors: ${input.competitors.join(", ")}`]
      : []),
    `Market: ${countryName(input.market.locationCode)}. Write the questions in ${language}.`,
    topic
      ? `Topic: ${topic}`
      : `Topic: pick one product, service or use case of this business${input.topics.length ? ` that isn't already tracked (${input.topics.join(", ")})` : ""}, named in at most five words.`,
    "",
    "Rules:",
    "- Natural questions a buyer would type, not keywords.",
    "- Don't put the brand into neutral questions.",
    "- Don't invent facts about the business.",
    ...(input.exclude.length
      ? [
          "- Don't repeat or reword any of these:",
          ...input.exclude.map((text) => `  - ${text}`),
        ]
      : []),
    "",
    topic
      ? "Reply with only the questions, one per line, with no numbering or quotes. I'll paste them into YummySEO."
      : "Reply with the topic name on the first line, then the questions, one per line, with no numbering or quotes. I'll type the topic name and paste the questions into YummySEO.",
  ].join("\n");
}
