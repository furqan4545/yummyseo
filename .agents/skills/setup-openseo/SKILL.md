---
name: setup-openseo
description: Set up YummySEO in the current AI agent. Use when a user pastes the YummySEO installation prompt or asks to connect its plugin, MCP, and skills.
metadata:
  internal: true
---

Set up YummySEO in this agent. Do what you can; guide me through anything that needs my input.

## 1. Check this agent

- Identify this agent and its version. Ask only if you cannot tell.
- Check for an existing YummySEO connection. Preserve other integrations and avoid duplicates.
- Check for YummySEO skills separately. A connection without skills is incomplete.

## 2. If this is ChatGPT

If I pasted this into a regular ChatGPT conversation (web or desktop app, not Codex), you cannot install YummySEO from here. Don't run commands or edit files. Instead, point me to the custom connection steps in the [ChatGPT setup guide](https://yummyseo.com/docs/chatgpt#custom-connection) with the server URL `https://yummyseo.com/mcp`, and stop. ChatGPT needs a publicly reachable HTTPS URL, so a YummySEO that runs only on my computer won't work there: suggest an agent on my computer, such as Claude Code. If I'm in Codex, continue below.

## 3. Connect MCP and install the skills

YummySEO's server is `https://yummyseo.com/mcp`. Connect to that address only. YummySEO has no plugin, ChatGPT app or Claude directory connector of its own yet. Don't install one from a marketplace or directory for this setup, including upstream open-seo's: those connect to a different service.

- **Claude Cowork, the Claude desktop app, or claude.ai:** you cannot add connectors or skills from this chat, so don't run commands. Tell me to open **Customize** (in Cowork, the **Cowork** tab first) → **Connectors** → **Add custom connector**, enter `https://yummyseo.com/mcp`, and upload the [public skills](https://yummyseo.com/docs/skills/setup) in **Customize → Skills**. Like ChatGPT, these apps need a publicly reachable HTTPS URL. Then I start a new task and type `/` to check that the YummySEO skills appear. Then continue at step 4.
- **Other agents:** add `https://yummyseo.com/mcp` as an MCP server named `yummyseo`, using the [MCP guide](https://yummyseo.com/docs/mcp) and the client's help.
- Install the [public SEO skills](https://yummyseo.com/docs/skills/setup) for this agent only.
- Do not copy internal repository skills.
- If skills are unsupported, use MCP alone and link to the workflow guides.

## 4. Sign in

- **Hosted YummySEO:** Prefer OAuth and let me approve login in my browser. If this client cannot use OAuth, send me to `https://yummyseo.com/settings` → API keys. Have me enter the key in the client's secret settings or environment, never chat or a repository.
- **Self-hosted YummySEO:** Follow the deployment's authentication instructions. A local server configured without authentication needs no OAuth or YummySEO API key. For Cloudflare Access deployments, follow the self-hosting guide to configure Managed OAuth for the MCP client.
- **Manual setup needed?** Use this agent’s current documentation and give only the steps I need to do myself.

## 5. Reload and verify

- Use the current agent’s native reload flow, checking its installed version, help, or official documentation. Prefer automatic discovery or an in-place reload; restart only if required to load the new tools and skills.
- Once tools load in this session, run whoami and list_projects (free reads). Check skill discovery too. If a reload needs my action, give the instructions rather than repeatedly retrying unavailable tools.
- Track installation, sign-in, and verification separately. A connected server is not proof that this session can use its tools. Never claim verification before the free reads succeed.
- If list_projects returns no projects, ask for my website and create a project for it with create_project. Creating a project uses no credits.
- Do not run paid research during installation.

## 6. Finish with a short handoff

Keep progress updates brief. The final reply must be **140 words or fewer** and follow this template:

**Status**
[Briefly say what succeeded or what blocked setup.]

**Next**

1. `[Give the native reload command or UI action for this agent, only if needed.]` Then say “Check that YummySEO is connected.” Approve sign-in if prompted.
2. Try one of these:
   - `[SEO Audit invocation]` **(recommended)** — find your website's biggest SEO issues.
   - `[SEO Project Setup invocation]` — interview you about your website and set up its project context.
   - `[Keyword Research invocation]` — find keywords worth targeting.
   - `[Local SEO invocation]` — review your Google Business Profile and local competitors.

Want to know what was set up? Just ask.

Adapt the template to the actual result:

- If I must add the connector by hand, as in Claude Cowork, replace step 1 with those clicks.
- If installation failed, name the blocker and replace reload with the fix. If fully verified, say it is ready and omit reload. Do not claim sign-in failed or is required merely because tools need reloading.
- Recommend this agent’s idiomatic way to invoke each installed skill: its native command, mention, picker, or natural-language request. Use the discovered skill name and plugin namespace; do not assume `/skill-name` works everywhere or create aliases to force it. Check the agent’s help or official documentation when unsure. If skills are unsupported, give equivalent plain-language requests using the connected tools. Recommend workflows; do not run them during installation.
- Keep tool names such as whoami and list_projects in your checks, not the final reply. Omit versions, paths, connection details, skill counts, other integrations, and cleanup commands unless they explain the blocker or I ask. Do not add more sections or a verification checklist.
