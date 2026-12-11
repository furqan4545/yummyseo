---
title: "Use YummySEO with ChatGPT"
description: "Connect ChatGPT to YummySEO with a custom connection, and check that it works."
---

Add YummySEO to chatgpt.com and the ChatGPT desktop app as a custom connection. It gives ChatGPT the YummySEO tools, and you sign in with your YummySEO account. YummySEO doesn't have a plugin in ChatGPT's directory yet.

If you paste the setup prompt into a regular ChatGPT chat, it sends you to these steps. ChatGPT cannot connect YummySEO by itself.

## Choose your setup path

| Where you want to work                   | How to connect                                                     |
| ---------------------------------------- | ------------------------------------------------------------------ |
| ChatGPT on the web or in the desktop app | [Add a custom connection](#custom-connection)                      |
| Codex in the ChatGPT desktop app         | [Paste the agent setup prompt in Codex](#codex-in-the-desktop-app) |

YummySEO billing is separate from your ChatGPT subscription. See [OpenAI's plan support](https://learn.chatgpt.com/docs/pricing) for Codex access.

## Custom connection

It works on ChatGPT Free and paid plans. It gives ChatGPT the YummySEO tools but not the SEO skills. To use it in the ChatGPT desktop app, add it on chatgpt.com first.

1. Sign in to [chatgpt.com](https://chatgpt.com).
2. If your version shows it, open **Settings → Security and login** and enable **Developer mode**. Some versions expose the custom connection flow directly in Plugins.
3. Open **Plugins**, select **+**, then **Create MCP App**. In versions with the older interface, look for **Settings → Apps → Advanced settings → Developer mode**, then **Create** or **Add custom app**.
4. Enter these details:

   | Field          | Value                        |
   | -------------- | ---------------------------- |
   | Name           | `YummySEO`                    |
   | Server URL     | `https://yummyseo.com/mcp` |
   | Authentication | `OAuth`                      |

   Type the full URL, including `https://`. These settings apply to hosted YummySEO. For a self-hosted instance, use your instance's address followed by `/mcp`. It must be a publicly reachable HTTPS endpoint with authentication supported by ChatGPT; localhost URLs cannot work from ChatGPT web. Follow the [self-hosting guide](/docs/self-hosting) or use a local Codex connection instead.

5. Review the custom connection notice and create the connection. Sign in to YummySEO in the window that opens and approve the connection. Return to ChatGPT. If the new plugin needs installation, open it under **Personal** and select **Install** or **+**.
6. Start a **new chat**. Open the **+ / tools** menu and select YummySEO. In versions that show **Developer mode** in that menu, choose it and enable YummySEO there. If the composer offers plugin mentions, you can also type `@` and select YummySEO.
7. Send the connection-check request below.

Use OAuth for this flow. You do not need to create a YummySEO API key or paste one into ChatGPT. Without the skills, you can still ask for keyword research, audits, or competitor research in plain language.

See [OpenAI's connection guide](https://developers.openai.com/plugins/deploy/connect-chatgpt) for its current interface.

## Codex in the desktop app

If you already use Codex in the desktop app, start a new **Codex** chat, then copy the [agent setup prompt](/docs/agent-setup#set-up-your-agent) into that chat. Codex can configure its own connection and guide you through sign-in. Approve the YummySEO login when prompted.

If you prefer manual setup, follow the [Codex guide](/docs/codex-plugin#connect-by-hand-in-the-desktop-app). Start a new Codex chat after installation if needed, then run the connection check below.

Codex and ChatGPT chats use separate connections. Run the connection check in the chat where you want to use YummySEO. For the current mode controls, see [OpenAI's desktop guide](https://learn.chatgpt.com/docs/app).

## Check that YummySEO is connected

Send this in a new chat with YummySEO selected:

```text
Use YummySEO to check my connection and list my projects. Do not run SEO research or create anything.
```

ChatGPT should call YummySEO and return your connection status and project list. An empty project list is a successful connection check too. These reads use no YummySEO credits.

If it says it cannot access YummySEO, or only describes how to connect, setup is still incomplete. Check that YummySEO is installed, signed in, and selected in this chat. Start a new chat after changing the connection.

Once the check succeeds, try:

```text
Use YummySEO to help me choose one SEO task for my website. Ask about my goal before starting paid research.
```

A custom connection doesn't include the SEO skills, so ask for the workflow in plain language, for example: "Use YummySEO to audit example.com and tell me what to fix first."

## Troubleshooting

| What you see                                            | What to do                                                                                                                                                                                                   |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| No Developer mode or Create MCP App option              | Check **Settings → Security and login** and **Settings → Plugins → Developer mode**. On a workspace plan, ask your admin whether custom connections are allowed.                                             |
| "Error fetching OAuth configuration: Unsafe URL"        | Enter the server URL in full as `https://yummyseo.com/mcp`, with no spaces. A URL without `https://` is rejected.                                                                                          |
| ChatGPT asks for a client ID or secret                  | Keep OAuth selected and wait for discovery. Open Advanced OAuth settings and use Dynamic Client Registration (DCR) if offered. You should not need to supply your own client credentials for hosted YummySEO. |
| The login window never appears                          | Allow the sign-in window to open, then retry authentication from the YummySEO connection's details.                                                                                                           |
| Login succeeds but tools are unavailable                | Finish installing the connection if prompted, start a new chat, and select YummySEO from the tools menu.                                                                                                          |
| ChatGPT gives general advice instead of calling YummySEO | Select YummySEO and resend the connection-check request. Check that ChatGPT calls a YummySEO tool.                                                                                                            |
| Codex works, but chatgpt.com cannot find YummySEO        | Connect ChatGPT web separately. It does not read your desktop Codex configuration.                                                                                                                           |
| You have no projects                                    | An empty project list still confirms the connection. Create a project in YummySEO when you are ready to start research.                                                                                       |

If setup still fails, contact [support@yummyseo.com](mailto:support@yummyseo.com) with your ChatGPT plan, web or desktop version, the step that failed, and the error message. Do not include passwords, API keys, or sign-in codes.

## Update YummySEO

Open the YummySEO connection's details under **Plugins**, select **Refresh** to reload the tools, and start a new chat. Refresh updates tool definitions; it does not add repository skills. If sign-in has expired, authenticate again. Local Codex update commands do not update ChatGPT web.

For Codex, use the [agent update prompt](/docs/agent-setup#update-your-skills) in your Codex environment.
