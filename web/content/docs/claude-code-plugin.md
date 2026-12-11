---
title: "Use YummySEO with Claude"
description: "Connect Claude Code, Claude Cowork and the Claude apps to YummySEO MCP, then add the YummySEO Agent Skills."
---

Connect Claude to the YummySEO MCP server, then add the SEO skills. YummySEO doesn't have a Claude plugin or a listing in Claude's connector directory yet, so you add the server by its address.

The address is `https://yummyseo.com/mcp`. For a self-hosted instance, use your instance's address followed by `/mcp`, such as `http://localhost:3001/mcp`. The instance's **Agent setup** page shows the exact address and a setup prompt that fills it in for you.

## Choose your setup path

| Where you want to work                          | How to connect                                        |
| ----------------------------------------------- | ----------------------------------------------------- |
| Claude Code                                     | [Connect in Claude Code](#connect-in-claude-code)     |
| Claude on the web, desktop or mobile, or Cowork | [Add a custom connector](#custom-connector)           |
| Not sure                                        | Paste the [setup prompt](/docs/agent-setup#set-up-your-agent) into your agent |

## Connect in Claude Code

Run this in your terminal. User scope makes YummySEO available across projects; use `--scope local` for the current repository only.

```bash
claude mcp add --transport http --scope user yummyseo https://yummyseo.com/mcp
```

For a self-hosted instance, replace the address with your own. Claude Code reaches it from your computer, so a local address such as `http://localhost:3001/mcp` works.

Then add the twelve SEO skills with the [skills setup guide](/docs/skills/setup#claude):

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

To use an API key instead of signing in, see [Connect with an API key](/docs/mcp#connect-with-an-api-key).

## Finish the login

Claude Code asks you to log in to YummySEO the first time it uses a YummySEO tool. If it doesn't, run `/mcp`, select YummySEO and approve the connection there. A local server configured without authentication needs no login.

## Run a skill

Skills you install with the skills CLI or copy into `~/.claude/skills` run by name:

```
/seo-project-setup
/seo-coach
/seo-audit
/ai-visibility-audit
/ai-prompt-research
/keyword-research
/keyword-clustering
/competitive-landscape
/competitor-analysis
/local-seo
/link-prospecting
/seo-report
```

## Custom connector

Use a custom connector in Claude on the web, desktop or mobile, and in Cowork. It gives Claude YummySEO's tools but not the SEO skills. Claude labels custom connectors **Custom**.

1. Open **Customize → Connectors**. In Cowork, open the **Cowork** tab first.
2. Click **Add** (or **+**), then choose **Add custom connector**.
3. Paste `https://yummyseo.com/mcp`, or your self-hosted address followed by `/mcp`.
4. Approve the YummySEO login when prompted.
5. Start a new chat or task and ask: "Use YummySEO to check my connection and list my projects." This check uses no YummySEO credits.

Claude connects to custom connectors over the internet, so a self-hosted address must be publicly reachable over HTTPS. A YummySEO that runs only on your computer works in Claude Code, not in the Claude apps.

Custom connectors are available on Free, Pro, Max, Team, and Enterprise plans. Free plans support one custom connector. To add the skills, [upload them](/docs/skills/setup#claude) under **Customize → Skills**.

## Update

YummySEO updates its tools on the server, so Claude Code gets the current tools in each new session. To update the skills, see [Agent setup and skill updates](/docs/agent-setup#update-your-skills).

## Remove

```bash
claude mcp remove yummyseo --scope user
```

## Troubleshooting

If the YummySEO connection doesn't show as authenticated, run `/mcp`, select YummySEO, and complete the login.

If Claude can list your projects but no YummySEO skills appear under `/`, the skills aren't installed. Add them with the [skills setup guide](/docs/skills/setup#claude).

If `claude mcp remove` reports that the server isn't found, it was added in another scope. Run `claude mcp list` to see it, then remove it with that scope.

## Other clients

This page covers Claude. For Codex in the CLI or the ChatGPT desktop app, see [Use YummySEO with Codex](/docs/codex-plugin). For ChatGPT, see the [ChatGPT guide](/docs/chatgpt). For Cursor or an API key setup, see [Set up YummySEO MCP](/docs/mcp) and [Set up YummySEO Agent Skills](/docs/skills/setup).
