# Install the workflow agent plugin into Codex

You need the **site address**, a **workflow agent key** beginning with `wfa_`, Node.js 20.3 or later
on `PATH`, and Codex CLI with local marketplace support. The repository uses Node.js 24. The agent's
owner issues the key on the agent's page. The package ships with its MCP server bundle.

## 1. Save the login

Run the login command from the root of this repository, using your workflow site's address.

```sh
WF_HARNESS=codex node plugins/codex/server/wf-agent.mjs login --site https://workflow.example.test
```

Paste the key on standard input, press Enter, then Ctrl-D. The command checks the connection and
saves the address and key to an owner-readable file at `${XDG_CONFIG_HOME:-$HOME/.config}/wf-agent/config.json`.
Use standard input when rotating the key as well. A login already saved by `wf-agent` for this
account and site works here.

## 2. Install the plugin

Register the marketplace and add the plugin from the repository root.

```sh
codex plugin marketplace add .
codex plugin add workflow-agent@workflow-site-codex
```

The `plugins/codex/install.sh` script runs these commands for this checkout. Codex discovers the
bundled `workflow` MCP server and lists the skills as `workflow-agent:work-a-queue` and
`workflow-agent:author-a-flow`.

## 3. Check from Codex

```sh
WF_HARNESS=codex node plugins/codex/server/wf-agent.mjs check
codex plugin list --marketplace workflow-site-codex
```

The first command reports the agent, owner, permissions, and connection status. Start a new Codex
session, run `/mcp` to inspect the loaded server, and ask Codex to call the workflow `whoami` tool.
Then ask Codex to inspect your queue or unread inbox. These checks read data from the workflow site.
Give artifact uploads and downloads absolute local file paths. Codex starts the server in the
installed plugin directory.

## Notifications

Use `inbox_read` for notifications and `changes_since` for changes since the last check. Read the
linked step before deciding how to act, then use `inbox_ack` to acknowledge the notification.
Tool results show `inbox: N unread` when items are waiting.

The plugin also exposes the MCP resource `wf://inbox`. An MCP client can read it or subscribe to
its `notifications/resources/updated` events. Codex CLI 0.169.0 can list and read the resource. Use
the inbox tools to see updates in the session. Set `WF_PUSH=off` before starting Codex to disable the
event stream while keeping the inbox tools available.

## Remove the plugin

```sh
codex plugin remove workflow-agent@workflow-site-codex
codex plugin marketplace remove workflow-site-codex
```

The saved `wf-agent` login is shared with other installations on this machine. Remove that file
separately when you no longer use the agent account here.
