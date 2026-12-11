import { createFileRoute } from "@tanstack/react-router";

// Public verification token expected at this well-known URL by OpenAI Apps.
// YummySEO hasn't submitted a ChatGPT app yet. Upstream's token verified
// open-seo's own app, so this answers 404 until YummySEO has a token.
const OPENAI_APPS_CHALLENGE_TOKEN: string | null = null;

export const Route = createFileRoute("/.well-known/openai-apps-challenge")({
  server: {
    handlers: {
      GET: async () => {
        if (!OPENAI_APPS_CHALLENGE_TOKEN) {
          return new Response("Not found", { status: 404 });
        }
        return new Response(OPENAI_APPS_CHALLENGE_TOKEN, {
          headers: {
            "content-type": "text/plain; charset=utf-8",
          },
        });
      },
    },
  },
});
