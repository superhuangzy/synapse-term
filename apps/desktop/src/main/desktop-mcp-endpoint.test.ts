import { expect, it, vi } from 'vitest';
import { DesktopLifecycle } from './desktop-lifecycle.js';
import { desktopMcpEndpointOptions } from './desktop-mcp-endpoint.js';

it('uses the same connection identity for calls and cleanup and preserves each cancellation signal', async () => {
  const lifecycle = new DesktopLifecycle({
    stopMcp: async () => undefined,
    stopSessions: async () => undefined,
  });
  const callTool = vi.fn(async () => 'accepted');
  const releaseCaller = vi.fn(async () => undefined);
  const endpoint = desktopMcpEndpointOptions(
    {
      getSettingsSnapshot: () => ({ enabled: true, approvalMode: 'read_only', port: 0 }),
      callTool,
      releaseCaller,
    },
    lifecycle,
  );
  const input = { sessionId: 'shared' };
  const first = new AbortController();
  const second = new AbortController();
  await endpoint.callTool('synapse_status', input, 'fixture', 'A', first.signal);
  await endpoint.callTool('synapse_status', input, 'fixture', 'B', second.signal);
  first.abort();
  endpoint.onCallerClosed?.('A');
  expect(callTool.mock.calls).toEqual([
    ['synapse_status', input, 'A', first.signal],
    ['synapse_status', input, 'B', second.signal],
  ]);
  expect(releaseCaller.mock.calls).toEqual([['A']]);
  expect(second.signal.aborted).toBe(false);
  await lifecycle.shutdown();
  await expect(async () =>
    endpoint.callTool('synapse_status', input, 'fixture', 'B', second.signal),
  ).rejects.toThrow('SESSION_EXPIRED');
  expect(callTool).toHaveBeenCalledTimes(2);
  endpoint.onCallerClosed?.('B');
  expect(releaseCaller.mock.calls).toEqual([['A'], ['B']]);
});
