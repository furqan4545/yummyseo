---
title: "Use YummySEO with Codex"
description: "Add YummySEO MCP and Agent Skills to Codex in the ChatGPT desktop app or the Codex CLI."
---

Connect Codex to the YummySEO MCP server, then add the SEO skills. YummySEO doesn't publish a Codex plugin yet, so you add the server by its address.

The address is `https://yummyseo.com/mcp`. For a self-hosted instance, use your instance's address followed by `/mcp`, such as `http://localhost:3001/mcp`. Codex reaches it from your computer, so a local address works.

## Desktop app

In the ChatGPT desktop app, open **Codex** and start a new chat. Paste the [agent setup prompt](/docs/agent-setup#set-up-your-agent) so Codex can configure YummySEO and guide you through sign-in.

Ask: “Use YummySEO to check my connection and list my projects.” The check uses no YummySEO credits. A tool call followed by your projects, or an empty list, confirms that this chat is connected.

Check [OpenAI's plan support](https://learn.chatgpt.com/docs/pricing) for access to your Codex client. Installing in Codex does not connect a regular chat on chatgpt.com. For that, use the [ChatGPT guide](/docs/chatgpt).

### Connect by hand in the desktop app

1. Open **Codex**, then **Settings → MCP servers → Add server**.
2. Name it `yummyseo`, choose **Streamable HTTP**, and enter the YummySEO address.
3. Save and select **Restart** when prompted.
4. Select **Authenticate** for YummySEO and approve sign-in when prompted. Skip this step for a local server configured without authentication.
5. Start a new Codex chat and ask: “Use YummySEO to check my connection and list my projects.”

Then add the skills with the [skills setup guide](/docs/skills/setup#codex). This local connection is separate from ChatGPT web. See [OpenAI's MCP documentation](https://learn.chatgpt.com/docs/extend/mcp).

## Connect in the CLI

Run these commands in your terminal:

```bash
codex mcp add yummyseo --url https://yummyseo.com/mcp
codex mcp login yummyseo
```

`codex mcp login` opens a browser to approve the YummySEO connection. Skip it for a local server configured without authentication. To use an API key instead of signing in, see [Connect with an API key](/docs/mcp#connect-with-an-api-key).

Then add the twelve SEO skills with the [skills setup guide](/docs/skills/setup#codex):

- SEO Project Setup
- SEO Coach
- SEO Audit
- AI Visibility Audit
- AI Prompt Research
- Keyword Research
- Keyword Clustering
- Competitive Landscape
- Competitor Analysis
- Local SEO
- Link Prospecting
- SEO Report

## Run a skill

Type `$` in Codex to see available skills, or ask Codex to run one by name, for example "run seo-project-setup" or "run seo-audit on example.com".

## Update

YummySEO updates its tools on the server, so Codex gets the current tools when it starts. To update the skills, see [Agent setup and skill updates](/docs/agent-setup#update-your-skills).

## Remove

```bash
codex mcp remove yummyseo
```

## Troubleshooting

If the YummySEO MCP server doesn't appear after restart, run `/mcp` in the Codex TUI to check its status, then run `codex mcp login yummyseo` again.

If it still doesn't authenticate, log out first and retry:

```bash
codex mcp logout yummyseo
codex mcp login yummyseo
```

If Codex reports `Authorization server response missing required issuer: expected https://yummyseo.com`, upgrade Codex CLI or the Codex desktop app to 0.147.0 or later. Codex 0.143 through 0.146 drop the issuer from the OAuth callback. You can also [connect with an API key](/docs/mcp#connect-with-an-api-key) instead of OAuth.

## Other clients

For ChatGPT web, use the [ChatGPT setup guide](/docs/chatgpt). For Claude, see [Use YummySEO with Claude](/docs/claude-code-plugin). For Cursor or an API key setup, see [Set up YummySEO MCP](/docs/mcp) and [Set up YummySEO Agent Skills](/docs/skills/setup).
