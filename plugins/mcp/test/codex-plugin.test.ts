import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ResourceUpdatedNotificationSchema } from '@modelcontextprotocol/sdk/types.js';
import type { Schemas } from '@wf/client';
import { describe, expect, it } from 'vitest';
import { loadConfig, saveLogin } from '../src/config.ts';
import { serve } from '../src/mcp.ts';
import { KEY, startFakeSite } from './fake-site.ts';
import { tempDir, until } from './harness.ts';

const root = resolve(import.meta.dirname, '../../..');
const codex = join(root, 'plugins/codex');
const inboxUri = 'wf://inbox';
const bundlePath = (harness: string) => join(root, 'plugins', harness, 'server/wf-agent.mjs');
const readConfig = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

describe('US-D-1 and US-D-33 native Codex plugin', () => {
  it('declares a server and both skills in the marketplace package', () => {
    const marketplace = readConfig(join(root, '.agents/plugins/marketplace.json'));
    expect(marketplace.name).toBe('workflow-site-codex');
    expect(marketplace.plugins).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'workflow-agent', source: { source: 'local', path: './plugins/codex' } })]),
    );
    const manifest = readConfig(join(codex, 'plugin.json'));
    expect(manifest.name).toBe('workflow-agent');
    expect(manifest.hooks).toBeUndefined();
    expect(existsSync(join(codex, 'hooks'))).toBe(false);
    const mcp = readConfig(join(codex, 'mcp.json'));
    expect(Object.keys(mcp.mcpServers)).toEqual(['workflow']);
    expect(mcp.mcpServers.workflow).toMatchObject({ type: 'stdio', command: 'node', env: { WF_HARNESS: 'codex' } });
    expect(mcp.mcpServers.workflow.env).not.toHaveProperty('WF_AGENT_KEY');
    expect(mcp.mcpServers.workflow.env).not.toHaveProperty('WF_SITE');
    for (const skill of ['author-a-flow', 'work-a-queue']) {
      expect(readFileSync(join(codex, 'skills', skill, 'SKILL.md'), 'utf8')).toContain(`\nname: ${skill}\n`);
    }
  });

  it('ships the same executable bundle and all 40 MCP tool schemas', async () => {
    expect(readFileSync(bundlePath('codex')).equals(readFileSync(bundlePath('claude-code')))).toBe(true);
    const site = await startFakeSite();
    const home = tempDir('wf-codex-login-');
    const savedLoginEnv = { XDG_CONFIG_HOME: home };
    saveLogin(site.url, KEY, savedLoginEnv);

    async function listTools(harness: string) {
      const transport = new StdioClientTransport({
        command: process.execPath,
        args: [bundlePath(harness), 'serve'],
        env: { ...savedLoginEnv, WF_HARNESS: harness, WF_PUSH: 'off', WF_STATE_DIR: join(home, 'state', harness) },
      });
      const client = new Client({ name: 'parity-test', version: '1.0.0' });
      try {
        await client.connect(transport);
        return (await client.listTools()).tools;
      } finally {
        await client.close();
      }
    }

    try {
      const [codexTools, claudeTools] = await Promise.all([listTools('codex'), listTools('claude-code')]);
      expect(codexTools).toHaveLength(40);
      expect(codexTools).toEqual(claudeTools);
    } finally {
      await site.close();
    }
  });
});

describe('US-D-32 Codex inbox resource', () => {
  it('delivers MCP resource updates to subscribers and reconnects from the last event', async () => {
    const site = await startFakeSite();
    const notification: Schemas['Event_inbox_item']['notification'] = {
      id: 'd5fce72e-37e7-4a40-ad96-7fba28ff109c',
      type: 'assignment',
      title: 'Artwork check assigned',
      link: '/steps/check-artwork',
      seq: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      readAt: null,
      ackedAt: null,
      runId: site.run.id,
      stepId: site.steps.queued.id,
      commentId: null,
      payload: {},
    };
    const event: Schemas['Event_inbox_item'] = { notification, unread: 1 };
    const streamCursors: (string | null)[] = [];
    const fetchFixture: typeof fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input);
      if (url.pathname === '/api/v1/agent/inbox') return Response.json({ items: [notification], next_cursor: null, unread: 1 });
      if (url.pathname === '/api/v1/agent/events') {
        streamCursors.push(new Headers(init?.headers).get('Last-Event-ID'));
        const sse = streamCursors.length === 1 ? `id: 1\nevent: inbox_item\ndata: ${JSON.stringify(event)}\n\n` : '';
        return new Response(sse, { headers: { 'content-type': 'text/event-stream' } });
      }
      return fetch(input, init);
    };
    const config = loadConfig({ WF_SITE: site.url, WF_AGENT_KEY: KEY, WF_HARNESS: 'codex', WF_STATE_DIR: tempDir() });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const handle = await serve({ config, transport: serverTransport, fetch: fetchFixture });
    const client = new Client({ name: 'resource-subscriber', version: '1.0.0' });
    const updatedResources: string[] = [];
    client.setNotificationHandler(ResourceUpdatedNotificationSchema, ({ params }) => {
      updatedResources.push(params.uri);
    });
    try {
      await client.connect(clientTransport);
      expect(client.getServerCapabilities()?.resources?.subscribe).toBe(true);
      expect((await client.listResources()).resources.map(({ uri }) => uri)).toContain(inboxUri);
      expect(streamCursors).toEqual([]);
      await client.subscribeResource({ uri: inboxUri });
      await until(() => updatedResources.includes(inboxUri));
      expect((await client.readResource({ uri: inboxUri })).contents).toEqual([
        expect.objectContaining({ uri: inboxUri, text: expect.stringContaining(notification.title) }),
      ]);
      await until(() => streamCursors.length >= 2);
      expect(streamCursors.slice(0, 2)).toEqual([null, '1']);
      await client.unsubscribeResource({ uri: inboxUri });
    } finally {
      await handle.close();
      await client.close();
      await site.close();
    }
  });
});
