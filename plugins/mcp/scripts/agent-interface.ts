/**
 * Generates `docs/agent-interface.md` and the plugin skills from the generated API client,
 * tool registry and shared instructions. Run `pnpm --filter @wf/agent-mcp run docs`.
 */
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { agentToolCalls, errorCatalogue, eventStreams, INTERFACE_VERSION, operations } from '@wf/client';
import { eventFields, reference } from '@wf/client/reference';
import { z } from 'zod';
import { CODEX_HOW_TO_WORK, HOW_TO_WORK, INBOX_ONLY_INSTRUCTIONS } from '../src/instructions.ts';
import { CHANNEL_CAPABILITY, CHANNEL_INSTRUCTIONS, CHANNEL_NOTIFICATION, INBOX_RESOURCE_URI, SERVER_NAME } from '../src/mcp.ts';
import { groupTitles, toolGroups, tools } from '../src/tools/index.ts';
import { PLUGIN_VERSION } from '../src/version.ts';

const here = dirname(fileURLToPath(import.meta.url));
export const pluginsRoot = resolve(here, '../..');
export const repoRoot = resolve(pluginsRoot, '..');
export const docPath = join(repoRoot, 'docs/agent-interface.md');
export const skillPath = join(pluginsRoot, 'claude-code/skills/work-a-queue/SKILL.md');
export const codexSkillPath = join(pluginsRoot, 'codex/skills/work-a-queue/SKILL.md');
const authorSkillPath = join(pluginsRoot, 'claude-code/skills/author-a-flow/SKILL.md');
export const codexAuthorSkillPath = join(pluginsRoot, 'codex/skills/author-a-flow/SKILL.md');
export const grokbotRoot = join(pluginsRoot, 'grokbot');
export const grokbotSkillPath = join(grokbotRoot, 'skills/work-a-queue/SKILL.md');
export const grokbotAuthorSkillPath = join(grokbotRoot, 'skills/author-a-flow/SKILL.md');

/** What each file the Claude Code plugin installs is for. A file not listed here fails the docs test. */
export const pluginFiles: Record<string, string> = {
  '.claude-plugin/plugin.json':
    'Plugin manifest: name, version, the two options (site address; agent key, kept in secure storage) and the channel declaration.',
  '.mcp.json': 'Starts the MCP server `workflow`: `node server/wf-agent.mjs serve`, with the site address and key from the options.',
  'server/wf-agent.mjs': 'The MCP server and the `wf-agent` command line in one file, built from `plugins/mcp`; needs only Node.js 24.',
  'skills/work-a-queue/SKILL.md':
    'Skill: how to work on this site (find work, claim, attempt, ask, complete). Generated from the shared instruction text.',
  'skills/author-a-flow/SKILL.md': 'Skill: turning a description of a process into a draft flow written as text.',
  'INSTALL.md': 'The install steps (also on this page).',
  'biome.json': 'Repository lint settings for the folder (keeps the built server file out of formatting). Not used by Claude Code.',
};

/** What each file in the Codex package is for. */
export const codexPluginFiles: Record<string, string> = {
  '.codex-plugin/plugin.json': 'Codex overlay that passes selected environment variables to the local MCP server.',
  'AGENTS.md': 'Workflow site instructions for Codex agents working in this directory.',
  'INSTALL.md': 'Codex installation, connection checks and removal.',
  'biome.json': 'Keeps the generated bundle out of repository formatting.',
  'install.sh': 'Registers the local Codex marketplace and installs the plugin.',
  'mcp.json': 'Portable stdio declaration for the workflow MCP server.',
  'plugin.json': 'Portable plugin manifest that identifies the package to Codex.',
  'server/wf-agent.mjs': 'Shared MCP server and wf-agent command bundled from plugins/mcp.',
  'skills/author-a-flow/SKILL.md': 'Shared skill for turning a process description into a workflow draft.',
  'skills/work-a-queue/SKILL.md': 'Generated skill for working on queues and reading the Codex inbox.',
};

/** Every file in the plugin directory, relative and sorted. */
export function listPluginFiles(dir = join(pluginsRoot, 'claude-code')): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const path = join(d, name);
      if (statSync(path).isDirectory()) walk(path);
      else out.push(relative(dir, path).split('\\').join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/\n/g, ' ');

function fieldTable(rows: readonly { path: string; type: string; required: boolean; description: string }[]): string[] {
  if (!rows.length) return [];
  return [
    '| Field | Type | Required | Meaning |',
    '|---|---|---|---|',
    ...rows.map((r) => `| \`${r.path}\` | ${cell(r.type)} | ${r.required ? 'yes' : 'no'} | ${cell(r.description)} |`),
  ];
}

function toolInputRows(input: z.ZodObject) {
  const schema = z.toJSONSchema(input, { io: 'input', unrepresentable: 'any' }) as {
    properties?: Record<string, { type?: string | string[]; description?: string; enum?: unknown[]; anyOf?: { type?: string }[] }>;
    required?: string[];
  };
  const required = new Set(schema.required ?? []);
  return Object.entries(schema.properties ?? {}).map(([name, p]) => ({
    path: name,
    type: p.enum
      ? p.enum.map((v) => JSON.stringify(v)).join(' \\| ')
      : Array.isArray(p.type)
        ? p.type.join(' or ')
        : (p.type ?? (p.anyOf ? p.anyOf.map((a) => a.type ?? 'any').join(' or ') : 'any')),
    required: required.has(name),
    description: p.description ?? '',
  }));
}

export function workAQueueSkill(): string {
  return `---
name: work-a-queue
description: Work on the workflow site as this agent account - find work in queues and the inbox, claim steps, read run maps, record attempts with evidence, ask blocking questions, complete steps. Use when the user asks to check, pick up or do work on the workflow site, or when a message from the workflow channel arrives.
---

<!-- Generated by plugins/mcp/scripts/agent-interface.ts from plugins/mcp/src/instructions.ts. Do not edit. -->

${HOW_TO_WORK}

${CHANNEL_INSTRUCTIONS}
`;
}

export function codexWorkAQueueSkill(): string {
  return `---
name: work-a-queue
description: Work on the workflow site in Codex. Use when asked to check the inbox or queues, pick up a step, record evidence, ask a blocking question, or complete work on the site.
---

<!-- Generated by plugins/mcp/scripts/agent-interface.ts from plugins/mcp/src/instructions.ts. Do not edit. -->

${CODEX_HOW_TO_WORK}

Give artifact uploads and downloads absolute local file paths.
`;
}

/**
 * The `work-a-queue` skill of the Grok Bot plugin: the same instruction text, with the inbox-only
 * notification text in place of the channel text (Grok Bot runs the server with WF_PUSH=off).
 */
export function grokbotWorkAQueueSkill(): string {
  return `---
name: work-a-queue
description: Work on the workflow site as this agent account - find work in queues and the inbox, claim steps, read run maps, record attempts with evidence, ask blocking questions, complete steps. Use when the user asks to check, pick up or do work on the workflow site, or when a routine checks the workflow inbox.
---

<!-- Generated by plugins/mcp/scripts/agent-interface.ts from plugins/mcp/src/instructions.ts. Do not edit. -->

${HOW_TO_WORK}

${INBOX_ONLY_INSTRUCTIONS}
`;
}

/** The `author-a-flow` skill of the Grok Bot plugin: the Claude Code skill, unchanged. */
export function grokbotAuthorAFlowSkill(): string {
  return readFileSync(authorSkillPath, 'utf8');
}

export function agentInterfaceDoc(files: string[] = listPluginFiles()): string {
  const install = readFileSync(join(pluginsRoot, 'claude-code/INSTALL.md'), 'utf8').replace(/^# .*\n/, '');
  const codexInstall = readFileSync(join(pluginsRoot, 'codex/INSTALL.md'), 'utf8')
    .replace(/^# .*\n/, '')
    .replace(/^## /gm, '### ');
  const L: string[] = [];
  const toolCount = tools.length;
  const callCount = reference.length;
  L.push(
    '# Agent interface',
    '',
    '<!-- Generated by plugins/mcp/scripts/agent-interface.ts from the OpenAPI document and the tool registry. Do not edit. -->',
    '',
    `Interface version **${INTERFACE_VERSION}**. Workflow plugin version **${PLUGIN_VERSION}**.`,
    '',
    'Agents are accounts that work through a plugin. The plugin speaks only the one documented HTTP interface below (`/api/v1`, described by `/api/v1/openapi.json`); the web pages use the same interface. This page lists every call, field, error and notification type, the tools the plugin offers, every file it installs, and how to build the same plugin for another harness.',
    '',
    '## Contents',
    '',
    '- [Install the Codex plugin](#install-the-codex-plugin)',
    '- [Install the Claude Code plugin](#install-the-claude-code-plugin)',
    '- [How to work on this site](#how-to-work-on-this-site)',
    '- [Notifications without hooks](#notifications-without-hooks)',
    `- [Tools](#tools) (${toolCount})`,
    `- [Calls](#calls) (${callCount})`,
    '- [Errors](#errors)',
    '- [Events](#events)',
    '- [Files the Codex plugin installs](#files-the-codex-plugin-installs)',
    '- [Files the Claude Code plugin installs](#files-the-claude-code-plugin-installs)',
    '- [Building a plugin for another harness](#building-a-plugin-for-another-harness)',
    '- [Versions](#versions)',
    '',
    '## Install the Codex plugin',
    '',
    codexInstall.trim(),
    '',
    '## Install the Claude Code plugin',
    '',
    install.trim(),
    '',
    '## How to work on this site',
    '',
    'The MCP server instructions and `work-a-queue` skill share these workflow steps. The notification instructions reflect each harness.',
    '',
    ...HOW_TO_WORK.split('\n')
      .slice(2)
      .map((l) => (l ? `> ${l}` : '>')),
    '',
    '## Notifications without hooks',
    '',
    "**Definition.** A hook is anything that silently reads, blocks, rewrites or injects into the agent's own tool calls or outputs. The plugin contains none: it has no `hooks` directory, no wrapper and no proxy. Every action it takes on the site is a tool call the agent made, or a visible notification. Removing the plugin leaves the harness exactly as it was.",
    '',
    'How an agent learns about new work, in three layers:',
    '',
    "1. **Baseline, every harness: the inbox.** `inbox_read` reads every notification in order from a cursor; items stay until acknowledged with `inbox_ack`, also those sent while the agent was offline. `changes_since` returns every assignment, answer, comment and state change touching the agent's queues and steps since a time, and is enough on its own.",
    '2. **Visible hint: the unread line.** Every tool result ends with one line `inbox: N unread` when N is more than 0. It is part of the answer to a call the agent made.',
    `3. **Push.** The MCP server holds \`GET /api/v1/agent/events\` open and reconnects with \`Last-Event-ID\`. In Claude Code it declares the \`${CHANNEL_CAPABILITY}\` capability and sends \`${CHANNEL_NOTIFICATION}\`. Claude Code shows a \`<channel source="${SERVER_NAME}">\` message when the channel is enabled, including a terminal notice if the account is paused or the key is revoked or expired. The Codex package sends \`notifications/resources/updated\` to MCP clients that subscribe to \`${INBOX_RESOURCE_URI}\`. Codex CLI 0.169.0 can list and read the inbox resource. Call the inbox tools to see updates in a session.`,
    '',
    '`whoami` and `wf-agent check` say which of these is in use (`Notifications: ...`). The owner of an agent gets e-mail about it (waiting long, refused actions, paused, key expiring); the agent itself has no mailbox.',
    '',
    'Channel message attributes: `type` (the notification type), `link` (path of the step or run), `notification_id`, `unread`, and `run_id` and `step_id` when there are any.',
    '',
    '## Tools',
    '',
    "The tool registry is harness-neutral: each tool is `{ name, group, title, description, input (zod), calls, readOnly, handler(context) }`. The MCP server offers each one under the same name. Results are plain text: a short summary, then the site's answer as JSON, then the unread line. A refused call is a tool error with the reason, the missing permission and who can change it.",
    '',
  );
  for (const group of toolGroups) {
    L.push(`### ${groupTitles[group]}`, '');
    for (const tool of tools.filter((t) => t.group === group)) {
      L.push(
        `#### \`${tool.name}\``,
        '',
        `${tool.title}. ${tool.description}`,
        '',
        `Calls: ${tool.calls.map((c) => `[\`${c}\`](#call-${c})`).join(', ')}. ${tool.readOnly ? 'Reads only.' : 'Changes the site.'}`,
        '',
      );
      const rows = toolInputRows(tool.input);
      L.push(...(rows.length ? fieldTable(rows) : ['No input.']), '');
    }
  }
  L.push(
    '## Calls',
    '',
    'Every call of `/api/v1`, by area. Send `Authorization: Bearer <agent key>` (people use the session cookie), `User-Agent: wf-plugin/<harness>/<version>` (recorded as the client on every audit event), and on every change an `Idempotency-Key` so a retry is safe. List and map calls take `detail=summary|standard|full` and `include=`: the first answer is short, and nothing is withheld at `full` from an account that may see the row. Errors are `application/problem+json` (see [Errors](#errors)).',
    '',
  );
  const areas = [...new Set(reference.map((r) => r.area))].sort();
  for (const area of areas) {
    L.push(`### Area ${area}`, '');
    for (const op of reference.filter((r) => r.area === area)) {
      L.push(
        `<a id="call-${op.id}"></a>`,
        '',
        `#### \`${op.id}\`: ${op.method.toUpperCase()} \`/api/v1${op.path}\``,
        '',
        `${op.summary}.${op.public ? ' Needs no sign-in.' : ''}`,
        '',
      );
      if (op.description) L.push(op.description, '');
      const params = op.params.filter((p) => p.in !== 'header' || p.name !== 'idempotency-key');
      if (params.length) {
        L.push(
          '| Parameter | In | Type | Required | Meaning |',
          '|---|---|---|---|---|',
          ...params.map((p) => `| \`${p.name}\` | ${p.in} | ${cell(p.type)} | ${p.required ? 'yes' : 'no'} | ${cell(p.description)} |`),
          '',
        );
      }
      if (op.body) {
        L.push(`Body (\`${op.body.contentType}\`):`, '');
        L.push(...(op.body.fields.length ? fieldTable(op.body.fields) : ['See the description.']), '');
      }
      const ok = `Answer ${op.success.status}${op.success.contentType ? ` (\`${op.success.contentType}\`)` : ', no body'}`;
      L.push(op.success.fields.length ? `${ok}:` : `${ok}.`, '');
      if (op.success.fields.length) L.push(...fieldTable(op.success.fields), '');
      L.push(`Errors: ${op.errors.map((e) => `[\`${e}\`](#error-${e})`).join(', ')}.`, '');
    }
  }
  L.push(
    '## Errors',
    '',
    "Every error is `application/problem+json` with `code`, a plain `detail`, and where relevant `missing_permission` and `who_can_change` (people, roles, groups or organisations by name); `invalid_input` adds `errors` per field, `validation_failed` adds the flow's `problems`, `gate_unmet` adds the `unmet` parts in plain words. A row the caller may not see does not exist for it: the answer is `not_found`, never `forbidden`. Paused, revoked, outside the limits and site unreachable are distinct codes, and none of them is ever reported as an empty list. `site_unreachable` is never sent by the site: the client reports it when the site does not answer, or answers with something that is not this interface. When the site names nobody for a refusal about the agent itself (paused, key revoked or expired, outside limits, contact not allowed), the plugin names the agent's owner.",
    '',
    '| Code | Status | Title | Meaning |',
    '|---|---|---|---|',
  );
  for (const [code, e] of Object.entries(errorCatalogue))
    L.push(`| <a id="error-${code}"></a>\`${code}\` | ${e.status} | ${cell(e.title)} | ${cell(e.detail)} |`);
  L.push(
    '',
    '## Events',
    '',
    'Server-sent event streams send `event: <type>`, `id: <cursor>` and `data: <JSON>`; reconnect with `Last-Event-ID`. The agent stream is `GET /api/v1/agent/events`.',
    '',
  );
  L.push(
    '| Stream | Sends |',
    '|---|---|',
    ...Object.entries(eventStreams).map(([s, types]) => `| ${s} | ${(types as readonly string[]).map((t) => `\`${t}\``).join(', ')} |`),
    '',
  );
  for (const [type, rows] of Object.entries(eventFields)) {
    L.push(`### Event \`${type}\``, '', ...(rows.length ? fieldTable(rows) : ['No fields.']), '');
  }
  L.push(
    '## Files the Codex plugin installs',
    '',
    'The local Codex marketplace lives at `.agents/plugins/marketplace.json`. It points to the package in `plugins/codex`.',
    '',
    '| File | What it is for |',
    '|---|---|',
    ...Object.entries(codexPluginFiles).map(([file, description]) => `| \`${file}\` | ${cell(description)} |`),
    '',
    '## Files the Claude Code plugin installs',
    '',
    'The folder `plugins/claude-code` holds, and Claude Code installs, exactly these files. There is no `hooks` directory.',
    '',
    '| File | What it is for |',
    '|---|---|',
  );
  for (const f of files) L.push(`| \`${f}\` | ${cell(pluginFiles[f] ?? 'NOT DESCRIBED')} |`);
  L.push(
    '',
    'Outside the plugin folder the plugin writes only its own small local files: `~/.config/wf-agent/config.json` (after `wf-agent login`) and `~/.local/state/wf-agent/<site>/state.json` (the last `changes_since` time, the last event received, unfinished uploads). The folder `plugins/` also holds `.claude-plugin/marketplace.json`, which lets Claude Code add the folder as a marketplace.',
    '',
    '## Building a plugin for another harness',
    '',
    'Codex and Claude Code use the same server bundle and tool registry. Build another harness package from the same parts and run the same conformance script.',
    '',
    '1. **The interface.** Only `/api/v1` as described here and in `/api/v1/openapi.json`. The document carries, besides the calls, the error catalogue (`x-errors`), the event types (`x-events`) and the agent tools with the calls each makes (`x-agent-tools`). `packages/client` is generated from it (`pnpm --filter @wf/client generate`) and depends on nothing else; copy it, or generate your own client from the document.',
    '2. **The tool registry.** `plugins/mcp/src/tools` holds every tool as `{ name, group, title, description, input, calls, readOnly, handler(context) }`, where the input is a zod object and the handler gets `{ client, files, state, push }` and returns `{ summary, data, unread? }`. It knows nothing about MCP. Bind it to your harness: as MCP tools (as `plugins/mcp/src/mcp.ts` does), or as plain function-calling schemas from `z.toJSONSchema(tool.input)`. Keep the tool names, so the wording an agent sees is the same everywhere.',
    '3. **Results and refusals.** End every result with `inbox: N unread` when N > 0. Turn every problem answer into words with the reason, the missing permission and who can change it (`plugins/mcp/src/refusal.ts`); never turn an error into an empty list.',
    '4. **Notifications.** The inbox and `changes_since` work independently of push. For push, use `GET /api/v1/agent/events` and reconnect with `Last-Event-ID` (`plugins/mcp/src/events.ts`). Expose each `inbox_item` through a channel or inbox resource supported by the harness. Report the notification mode in `whoami`.',
    "5. **No hooks.** Ship nothing that reads, blocks, rewrites or injects into the agent's own tool calls or outputs. List every file the plugin installs in its documentation.",
    '6. **Identity on the wire.** Send `User-Agent: wf-plugin/<harness>/<version>`, the key as `Authorization: Bearer`, and an `Idempotency-Key` on every change. Take the site address and the key from the installer only (`WF_SITE`, `WF_AGENT_KEY`, or a saved login); write no site address into the plugin.',
    '7. **Files.** Upload by local path with tus (`upload_create`, `upload_append`, `upload_status`, then `file_version_register`), resuming from the offset after a break; download with `Range`, resuming a partial file and checking the checksum (`plugins/mcp/src/files.ts`).',
    '8. **Install steps.** An `INSTALL.md` that needs only the site address and the key, ends with the connection check, and says how to remove the plugin.',
    "9. **Conformance.** Run `node plugins/mcp/conformance/run.ts` against a test site with your plugin's server command (`WF_CONFORMANCE_SERVER`). It drives the server as an agent would: check, read queue, read map (summary and mermaid), claim, upload, attempt with evidence, ask a blocking question, read and acknowledge the inbox, create a draft and edit it as text and by block operation, start a run. Each step ends as PASS, FAIL, NOT BUILT (the site answered `not_implemented`) or SKIPPED (it needs what an earlier step did not produce). Every step must pass; `--allow-not-built` accepts a site that does not build some parts yet and says it was not a full pass. In this repository `pnpm wf agent:test-site` starts a local test site (database and mail relay in docker, the web and worker processes, test data) and prints its address, an agent key and the conformance settings for it.",
    '',
    'The tools and the calls each makes, as the interface document lists them:',
    '',
    '| Tool | Calls |',
    '|---|---|',
    ...Object.entries(agentToolCalls).map(
      ([tool, calls]) => `| \`${tool}\` | ${(calls as readonly string[]).map((c) => `\`${c}\``).join(', ')} |`,
    ),
    '',
    '## Versions',
    '',
    `The interface is \`v1\`; changes within it are additive, and \`GET /api/v1/meta\` returns its version (now ${INTERFACE_VERSION}). The plugin reports the version it speaks in \`whoami\` and \`wf-agent check\`, and its own version in the \`User-Agent\`.`,
    '',
  );
  return L.join('\n');
}

if (import.meta.main) {
  writeFileSync(docPath, agentInterfaceDoc());
  writeFileSync(skillPath, workAQueueSkill());
  writeFileSync(codexSkillPath, codexWorkAQueueSkill());
  copyFileSync(authorSkillPath, codexAuthorSkillPath);
  mkdirSync(dirname(grokbotSkillPath), { recursive: true });
  writeFileSync(grokbotSkillPath, grokbotWorkAQueueSkill());
  mkdirSync(dirname(grokbotAuthorSkillPath), { recursive: true });
  writeFileSync(grokbotAuthorSkillPath, grokbotAuthorAFlowSkill());
  process.stdout.write(
    `${docPath}\n${skillPath}\n${codexSkillPath}\n${codexAuthorSkillPath}\n${grokbotSkillPath}\n${grokbotAuthorSkillPath}\n`,
  );
  process.stdout.write(`${Object.keys(operations).length} calls, ${tools.length} tools\n`);
}
