---
title: "Install YummySEO skills"
description: "Which ways of adding YummySEO include the SEO skills, how to check what your agent has, and how to add the skills where they're missing."
---

**Connecting YummySEO gives your agent the tools. The skills are a separate install.**

Skills are instruction files that walk your agent through a complete SEO workflow, such as an audit or keyword research, and save the result as a report in your project. Every way of adding YummySEO gives your agent the tools. Without the skills, it can still research what you ask for in plain language, but it won't follow YummySEO's workflows.

YummySEO doesn't publish an agent plugin yet. A custom connector in Claude, a custom connection in ChatGPT, and an MCP server added to Claude Code, Codex or another agent all give your agent the tools only. Add the skills with the steps below.

## Check what your agent has

| Agent        | How to check                                                                                       |
| ------------ | -------------------------------------------------------------------------------------------------- |
| Claude       | Type `/` and look for YummySEO skills such as `seo-coach`.                                          |
| ChatGPT      | Select YummySEO with `@`, then ask which YummySEO skills it can use. The `@` menu doesn't list them. |
| Codex        | Type `$` and look for YummySEO skills such as `seo-coach`.                                          |
| Other agents | Look in the agent's skill list or skills folder for `seo-coach`.                                   |

If your agent can list your YummySEO projects but has no YummySEO skills, it has the tools only. Add the skills below.

## Add the skills

### Claude

In Claude Code, install the skills with the [skills CLI](#cursor-hermes-grok-bot-and-other-agents) below and choose Claude Code as the agent.

In the Claude app, claude.ai or Cowork, connect YummySEO with a [custom connector](/docs/claude-code-plugin#custom-connector), then upload the skills:

1. Download the [skills repository](https://github.com/every-app/open-seo) as a ZIP (**Code → Download ZIP**) and unzip it.
2. Open `plugins/openseo/skills` and compress each skill folder you want into its own ZIP. Compress the folder itself, not the files inside it.
3. Upload each ZIP under **Customize → Skills**, then turn the skill on.

Skills in Claude chat and Cowork need **Code execution and file creation** turned on under **Settings → Capabilities**. On Team and Enterprise plans, an Owner controls this setting.

### ChatGPT

ChatGPT on the web and in the desktop app uses a [custom connection](/docs/chatgpt#custom-connection), which has the tools only. Ask for workflows in plain language there.

### Codex

[Connect YummySEO MCP in Codex](/docs/codex-plugin), then install the skills with the [skills CLI](#cursor-hermes-grok-bot-and-other-agents) below and choose Codex as the agent.

### Cursor, Hermes, Grok Bot and other agents

Connect [YummySEO MCP](/docs/mcp), then install the skills with the skills CLI:

```bash
npx skills add https://github.com/every-app/open-seo/tree/main/plugins/openseo/skills
```

It asks which skills to install and for which agent. To skip the questions, add `--skill '*'` for every skill and `--agent` with your agent's name, such as `--agent cursor`.

For Hermes, install each skill through its skills hub instead, so Hermes can check for updates:

```bash
hermes skills install every-app/open-seo/plugins/openseo/skills/seo-coach
```

For Grok Bot, paste the [setup prompt](/docs/agent-setup#grok-bot) into your Bot.

To copy the files yourself, clone the [skills repository](https://github.com/every-app/open-seo) and copy the folders in `plugins/openseo/skills` into your agent's skills folder, such as `~/.claude/skills` or `~/.codex/skills`.

## Keep the skills up to date

YummySEO updates the tools on its server. Skills are files in your agent, so they update through whatever installed them:

- Skills uploaded under **Customize → Skills** in Claude: upload the new versions the same way.
- Everything else: use the [update prompt or commands](/docs/agent-setup#update-your-skills) on Agent setup.

## Next step

Start with [SEO Project Setup](/docs/skills/seo-project-setup) for a new SEO project, or [SEO Coach](/docs/skills/seo-coach) if you're not sure which workflow to run first.
