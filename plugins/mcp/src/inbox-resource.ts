import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ErrorCode, McpError, SubscribeRequestSchema, UnsubscribeRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import type { WfClient } from '@wf/client';

export const INBOX_RESOURCE_URI = 'wf://inbox';

/** A read-only inbox snapshot with standard MCP invalidation for subscribed clients. */
export function registerInboxResource(server: McpServer, client: WfClient, startPush?: () => void) {
  server.registerResource(
    'workflow-inbox',
    INBOX_RESOURCE_URI,
    {
      title: 'Workflow inbox',
      description: 'Recent workflow notifications. Use inbox_read for more pages and inbox_ack to acknowledge an item.',
      mimeType: 'application/json',
    },
    async (uri) => {
      const inbox = await client.call('inbox_read', { query: { limit: 30, unacked_only: true } });
      return { contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(inbox) }] };
    },
  );

  let subscribed = false;
  if (startPush) {
    const setSubscription = (uri: string, enabled: boolean) => {
      if (uri !== INBOX_RESOURCE_URI) throw new McpError(ErrorCode.InvalidParams, `Unknown resource: ${uri}`);
      subscribed = enabled;
      if (enabled) startPush();
      return {};
    };
    server.server.setRequestHandler(SubscribeRequestSchema, ({ params }) => setSubscription(params.uri, true));
    server.server.setRequestHandler(UnsubscribeRequestSchema, ({ params }) => setSubscription(params.uri, false));
  }

  return async () => {
    if (subscribed) await server.server.sendResourceUpdated({ uri: INBOX_RESOURCE_URI });
  };
}
