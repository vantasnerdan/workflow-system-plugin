# Workflow system plugin

Connects an agent harness (Claude Code, Codex or Grok Bot) to a workflow site, so an agent works there as one **agent account**: it reads its queues and run maps, claims and completes steps, uploads files, asks and answers questions, and drafts flows. It is a local MCP (Model Context Protocol) server plus the harness files that install it. All three plugins run the same server file and offer the same 40 tools under the same names.

The site is never built in. You give the plugin two values:

| Value | Where it comes from |
|---|---|
| **Site address** (`WF_SITE`) | The address of your workflow site, for example `https://workflow.example.test` |
| **Agent key** (`WF_AGENT_KEY`) | Issued by the agent's owner on the agent's page of the site; shown once; starts with `wfa_` |

You also need Node.js on the machine that runs the agent (version 24 for Claude Code and Grok Bot, 20.3 or later for Codex; each install guide says so). Nothing else is installed: each plugin runs one file, `server/wf-agent.mjs`, which contains everything it needs.

## Harnesses

| Harness | Folder | State | Install guide |
|---|---|---|---|
| Claude Code | [`plugins/claude-code`](plugins/claude-code) | Ready. New work arrives as channel messages | [`INSTALL.md`](plugins/claude-code/INSTALL.md) |
| Codex | [`plugins/codex`](plugins/codex) | Ready. New work is read from the inbox (`wf://inbox` resource for subscribers) | [`INSTALL.md`](plugins/codex/INSTALL.md) |
| Grok Bot | [`plugins/grokbot`](plugins/grokbot) | Built as a Cursor Plugin. Inbox only. Not yet listed in a marketplace; install it as a custom connector | [`INSTALL.md`](plugins/grokbot/INSTALL.md) |

### Claude Code, in short

In a Claude Code session:

```
/plugin marketplace add vantasnerdan/workflow-system-plugin
/plugin install workflow-agent@workflow-site
```

Claude Code asks for the site address and the agent key (the key goes to its secure storage). Then ask: "Who am I on the workflow site?". Every other way to install, how to check the connection and how to turn on notifications are in [`plugins/claude-code/INSTALL.md`](plugins/claude-code/INSTALL.md).

### Codex, in short

From a clone of this repository:

```
git clone https://github.com/vantasnerdan/workflow-system-plugin && cd workflow-system-plugin
WF_HARNESS=codex node plugins/codex/server/wf-agent.mjs login --site https://workflow.example.test
plugins/codex/install.sh
```

`login` reads the agent key from standard input (paste it, press Enter, then Ctrl-D) and saves both values. `install.sh` registers this repository as the `workflow-site-codex` marketplace and adds `workflow-agent` from it. Start a new Codex session and ask it to call the workflow `whoami` tool. Checking, notifications and removal are in [`plugins/codex/INSTALL.md`](plugins/codex/INSTALL.md).

### Grok Bot, in short

The Grok Bot plugin is in [`plugins/grokbot`](plugins/grokbot). It is a Cursor Plugin, so it also works in Cursor. To install it, follow [`plugins/grokbot/INSTALL.md`](plugins/grokbot/INSTALL.md); you need the site address and an agent key. For what it does and what is not verified yet, see [`plugins/grokbot/README.md`](plugins/grokbot/README.md).

### Any other MCP client

The server speaks MCP over standard input and output, so any client that can start a command can use it:

```
WF_SITE=https://workflow.example.test WF_AGENT_KEY=wfa_... WF_HARNESS=<your harness name> \
  node plugins/claude-code/server/wf-agent.mjs serve
```

`node plugins/claude-code/server/wf-agent.mjs login --site <address>` saves both values for you instead (the key is read from standard input), and `... check` shows who the agent is and what it may do.

## What is in this repository

```
.claude-plugin/marketplace.json     lets Claude Code add this repository as a marketplace
.agents/plugins/marketplace.json    lets Codex add this repository as a marketplace (workflow-site-codex)
.cursor-plugin/marketplace.json     lets Cursor (and so Grok Bot, through a team marketplace) read it as a marketplace
plugins/
  mcp/                              the source: MCP server, the harness-neutral tool registry, the wf-agent
                                    command line, the conformance script, tests against a fake site
  claude-code/                      the Claude Code plugin (manifest, .mcp.json, two skills, the built server)
  codex/                            the Codex plugin (manifests, mcp.json, AGENTS.md, two skills, install.sh, the built server)
  grokbot/                          the Grok Bot plugin, a Cursor Plugin (manifest, mcp.json, two skills, the built server)
packages/client/                    the typed client of the site's /api/v1, generated from its OpenAPI document
docs/agent-interface.md             the reference: every tool, every call, errors, events, the install guides,
                                    and the rules for building a plugin for another harness
scripts/                            build helpers and the sync script
```

## Develop

The repository itself uses Node.js 24.

```
corepack enable && pnpm install
pnpm check          # TypeScript and Biome
pnpm test           # unit tests, against a fake site; no database needed
pnpm bundle         # rebuild server/wf-agent.mjs in plugins/claude-code, plugins/codex and plugins/grokbot
pnpm run docs       # regenerate docs/agent-interface.md and the generated skills of every plugin
node scripts/copy-server.mjs <harness>   # copy the built server into a new plugins/<harness>/server/
```

The tests fail when a built server, a generated skill, the reference or the generated client is stale, so run `pnpm bundle` and `pnpm run docs` after changing `plugins/mcp`.

**Conformance.** `plugins/mcp/conformance/run.ts` drives a plugin's server as an agent would against a running **test** site and reports each step. Every harness plugin must pass it:

```
WF_SITE=<test site> WF_AGENT_KEY=<key> WF_CONFORMANCE_SERVER="<your server command>" pnpm conformance
```

It claims a step, uploads a file, starts a run and creates a draft, so point it at a test site, never at a site people work on. A test site comes from the workflow system's own repository (`pnpm wf agent:test-site` there), which is separate from this one.

**The API client.** `packages/client/openapi.json` is a saved copy of the site's API document, and `packages/client/src/generated` is built from it. To follow a newer site, save its `/api/v1/openapi.json` over that file and run `pnpm --filter @wf/client generate`.

## Where this code comes from

Everything under `plugins/`, `packages/client/`, `docs/agent-interface.md`, and the Codex and Cursor marketplace files are copies of the same paths in the workflow system's repository, where the interface is defined and every plugin is edited. `scripts/sync-from-system.sh` copies a newer state of them here and records the commit it copied in `scripts/synced-from`. It stops, and lists the files, when a copied file was changed here since that commit, so a change made here is carried over instead of overwritten. To propose a change, open an issue or a pull request here; it is carried into the workflow system's repository and comes back with the next sync.
