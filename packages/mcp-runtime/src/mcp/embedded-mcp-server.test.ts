import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

import { describe, expect, it, vi } from 'vitest';

import { EmbeddedMcpServer } from './embedded-mcp-server.js';
import { generateMcpToken, type McpSettings } from './mcp-settings.js';

function createServer(settings: McpSettings): EmbeddedMcpServer {
  return new EmbeddedMcpServer({
    getSettings: () => settings,
    callTool: async (name, input) => ({ name, input }),
  });
}

describe('EmbeddedMcpServer', () => {
  it('requires initialization before allocating a transport and can still accept clients', async () => {
    const token = generateMcpToken();
    const server = createServer({ enabled: true, approvalMode: 'managed', port: 0, token });
    await server.start();
    try {
      const response = await fetch(server.status.connectionString!, {
        method: 'POST',
        headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      });
      expect(response.status).toBe(400);
      expect(response.headers.has('mcp-session-id')).toBe(false);
    } finally {
      await server.stop();
    }
  });

  it('waits for startup before completing a concurrent stop', async () => {
    const server = createServer({
      enabled: true,
      approvalMode: 'managed',
      port: 0,
      token: generateMcpToken(),
    });
    try {
      await Promise.all([server.start(), server.stop()]);
      expect(server.status).toEqual({ running: false });
    } finally {
      await server.stop();
    }
  });

  it('refuses to start when disabled or tokenless', async () => {
    await expect(
      createServer({ enabled: false, approvalMode: 'read_only', port: 0 }).start(),
    ).rejects.toThrow(/未启用/);
    await expect(
      createServer({ enabled: true, approvalMode: 'read_only', port: 0 }).start(),
    ).rejects.toThrow(/token/i);
  });

  it('listens only on loopback and exposes the /mcp path', async () => {
    const token = generateMcpToken();
    const server = createServer({ enabled: true, approvalMode: 'managed', port: 0, token });
    try {
      await server.start();
      expect(server.status.running).toBe(true);
      expect(server.status.port).toBeGreaterThan(0);
      expect(server.status.connectionString).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
    } finally {
      await server.stop();
    }
    expect(server.status.running).toBe(false);
  });

  it('rejects missing or invalid bearer tokens before MCP handling', async () => {
    const token = generateMcpToken();
    const server = createServer({ enabled: true, approvalMode: 'read_only', port: 0, token });
    await server.start();
    try {
      const url = server.status.connectionString!;
      expect((await fetch(url)).status).toBe(401);
      expect(
        (await fetch(url, { headers: { authorization: `Bearer wrong-token` }, method: 'POST' }))
          .status,
      ).toBe(401);
    } finally {
      await server.stop();
    }
  });

  it('registers exactly the eight synapse tools over Streamable HTTP', async () => {
    const token = generateMcpToken();
    const server = createServer({ enabled: true, approvalMode: 'managed', port: 0, token });
    await server.start();
    const transport = new StreamableHTTPClientTransport(new URL(server.status.connectionString!), {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    });
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    try {
      await client.connect(transport as never);
      const tools = await client.listTools();
      expect(tools.tools.map((tool) => tool.name).sort()).toEqual([
        'synapse_execute',
        'synapse_finish_interactive',
        'synapse_input',
        'synapse_interrupt',
        'synapse_observe',
        'synapse_start_interactive',
        'synapse_status',
        'synapse_wait',
      ]);
      const statusTool = tools.tools.find((tool) => tool.name === 'synapse_status');
      expect(statusTool?.description).toContain('不会触发 Probe');
      expect(statusTool?.description).toContain('只读核对到此为止');
      expect(
        statusTool?.description?.match(/synapse_\w+|executionContextId|expectedContextId/g),
      ).toEqual([
        'synapse_observe',
        'executionContextId',
        'expectedContextId',
        'synapse_execute',
        'synapse_start_interactive',
      ]);
      const startTool = tools.tools.find((tool) => tool.name === 'synapse_start_interactive');
      expect(startTool?.description).toContain('不附加完成 Probe');
      expect(startTool?.inputSchema).toHaveProperty('properties.inputGrantMode');
      const inputTool = tools.tools.find((tool) => tool.name === 'synapse_input');
      expect(inputTool?.description).toContain('inputRequestId');
      expect(inputTool?.description).toContain('不回显 text 原文');
      const finishTool = tools.tools.find((tool) => tool.name === 'synapse_finish_interactive');
      expect(finishTool?.description).toContain('observedCursor');
    } finally {
      await client.close();
      await server.stop();
    }
  });

  it('derives a per-connection caller identity and reports connection close', async () => {
    const token = generateMcpToken();
    const callerIds: Array<string | undefined> = [];
    let closedId: string | undefined;
    const server = new EmbeddedMcpServer({
      getSettings: () => ({ enabled: true, approvalMode: 'full', port: 0, token }),
      callTool: async (_name, _input, _authorizedToken, callerId) => {
        callerIds.push(callerId);
        return { ok: true };
      },
      onCallerClosed: (callerId) => {
        closedId = callerId;
      },
    });
    await server.start();
    const transport = new StreamableHTTPClientTransport(new URL(server.status.connectionString!), {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    });
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    try {
      await client.connect(transport as never);
      await client.callTool({ name: 'synapse_status', arguments: { sessionId: 'session-1' } });
      expect(callerIds).toEqual([transport.sessionId]);
      expect(transport.sessionId).toEqual(expect.any(String));

      const sessionId = transport.sessionId;
      await transport.terminateSession();
      await client.close();
      await vi.waitFor(() => expect(closedId).toBe(sessionId));
    } finally {
      await server.stop();
    }
  });
});
