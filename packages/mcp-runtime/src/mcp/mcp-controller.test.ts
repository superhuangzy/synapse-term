import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { describe, expect, it, vi } from 'vitest';

import { createFakeTerminalBackend } from '@synapse-term/test-kit';
import { SessionActor } from '@synapse-term/terminal-service';

import { ApprovalQueue } from './approval-queue.js';
import { EmbeddedMcpServer } from './embedded-mcp-server.js';
import { McpController, type McpSessionSource } from './mcp-controller.js';
import { generateMcpToken } from './mcp-settings.js';
import { registerMcpTools } from './mcp-tools.js';

function createSource() {
  const actors = new Map<string, SessionActor>();
  const listeners = new Set<(sessionId: string) => void>();
  const source: McpSessionSource = {
    get: (id) => actors.get(id),
    titleOf: (id) => actors.get(id)?.snapshot.title ?? id,
    onRemoved: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return {
    source,
    async add(id: string) {
      const backend = createFakeTerminalBackend();
      const actor = new SessionActor(id, backend, { title: id, terminalType: 'bash' });
      await actor.markPtyRunning();
      actors.set(id, actor);
      return {
        actor,
        backend,
        remove: () => {
          actors.delete(id);
          listeners.forEach((listener) => listener(id));
        },
      };
    },
  };
}

async function createController(enabled = false) {
  const directory = await mkdtemp(join(tmpdir(), 'synapse-controller-'));
  const sessions = createSource();
  const queue = new ApprovalQueue();
  const serverOperations: string[] = [];
  const controller = new McpController({
    settingsStoreDirectory: directory,
    sessions: sessions.source,
    approvalQueue: queue,
    initialSettings: {
      enabled,
      approvalMode: 'managed',
      ...(enabled ? { token: generateMcpToken() } : {}),
    },
    serverOverride: {
      start: async () => {
        serverOperations.push('start');
      },
      stop: async () => {
        serverOperations.push('stop');
      },
    },
  });
  return { controller, queue, serverOperations, sessions };
}

async function flushActorQueue(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe('McpController', () => {
  it('coalesces concurrent Sharing and lets cancellation win during subscription', async () => {
    const { controller, sessions } = await createController(true);
    const { actor } = await sessions.add('pending');
    const subscribe = vi.spyOn(actor, 'onPtyOutputAfterBoundary');
    const shares = [controller.share('pending'), controller.share('pending')];
    await controller.unshare('pending');
    await Promise.allSettled(shares);
    expect(controller.listShared()).toEqual([]);
    expect(subscribe).toHaveBeenCalledTimes(1);
    await controller.share('pending');
    expect(controller.listShared()).toHaveLength(1);
    actor.dispose();
  });

  it('共享后交换名称，清单按 ID 读取当前名称并保留登记时间', async () => {
    const { controller, sessions } = await createController(true);
    const first = await sessions.add('a');
    const second = await sessions.add('b');
    await controller.share('a');
    const initial = await controller.share('b');

    await first.actor.rename('b');
    await second.actor.rename('a');
    const expected = [
      { ...initial[0], title: 'b' },
      { ...initial[1], title: 'a' },
    ];
    expect(controller.listShared()).toEqual(expected);
    expect(await controller.share('a')).toEqual(expected);
    expect(await controller.unshare('b')).toEqual([expected[0]]);
    first.actor.dispose();
    second.actor.dispose();
  });

  it('keeps Sharing and the same endpoint while changing only approval mode', async () => {
    const { controller, sessions, serverOperations } = await createController();
    await controller.updateSettings({ enabled: true });
    const { actor } = await sessions.add('mode');
    const initial = await controller.share('mode');
    await controller.updateSettings({ approvalMode: 'managed' });
    await controller.updateSettings({ enabled: true });
    expect(serverOperations).toEqual(['start']);
    expect(controller.listShared()).toEqual(initial);
    actor.dispose();
  });

  it('serializes endpoint transitions and merges patches against the last saved settings', async () => {
    const { controller, serverOperations } = await createController();
    const [first, second] = await Promise.all([
      controller.updateSettings({ enabled: true }),
      controller.updateSettings({ port: 5512 }),
    ]);
    expect(first.port).toBe(4739);
    expect(second).toMatchObject({ enabled: true, token: first.token, port: 5512 });
    expect(serverOperations).toEqual(['start', 'stop', 'start']);
  });

  it('preserves settings and Sharing when a settings write fails', async () => {
    const file = join(await mkdtemp(join(tmpdir(), 'synapse-settings-')), 'file');
    await writeFile(file, 'not a directory');
    const sessions = createSource();
    const controller = new McpController({
      settingsStoreDirectory: file,
      sessions: sessions.source,
      initialSettings: { enabled: true, token: generateMcpToken() },
    });
    const { actor } = await sessions.add('save');
    const before = controller.getSettingsSnapshot();
    await controller.share('save');
    await expect(controller.updateSettings({ enabled: false })).rejects.toThrow();
    expect(controller.getSettingsSnapshot()).toEqual(before);
    expect(controller.listShared()).toHaveLength(1);
    actor.dispose();
  });

  it('rejects malformed settings patches without resetting the endpoint', async () => {
    const { controller, serverOperations } = await createController(true);
    const before = controller.getSettingsSnapshot();
    for (const patch of [{ approvalMode: 'invalid' }, { token: '' }, { port: 0 }, { enabled: 1 }]) {
      await expect(controller.updateSettings(patch)).rejects.toThrow();
    }
    expect(controller.getSettingsSnapshot()).toEqual(before);
    expect(serverOperations).toEqual([]);
  });

  it('starts only when enabled and reconciles the loopback endpoint', async () => {
    const { controller, serverOperations } = await createController();
    await controller.reload();
    expect(serverOperations).toEqual([]);
    await controller.updateSettings({ enabled: true, approvalMode: 'full' });
    expect(serverOperations).toEqual(['start']);
    const settings = await controller.getSettings();
    expect(settings.enabled).toBe(true);
    expect(settings.approvalMode).toBe('full');
    await controller.updateSettings({ enabled: false });
    expect(serverOperations).toEqual(['start', 'stop']);
  });

  it('starts on the fixed default port and restarts on an explicitly changed port', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-controller-port-'));
    const sessions = createSource();
    const startPorts: number[] = [];
    const controller = new McpController({
      settingsStoreDirectory: directory,
      sessions: sessions.source,
      serverOverride: {
        start: async (port) => {
          startPorts.push(port ?? -1);
        },
        stop: async () => undefined,
      },
    });

    await controller.reload();
    await controller.updateSettings({ enabled: true });
    expect(startPorts).toEqual([4_739]);

    await controller.updateSettings({ port: 5_123 });
    expect(startPorts).toEqual([4_739, 5_123]);
    await expect(controller.getSettings()).resolves.toMatchObject({ port: 5_123 });
  });

  it('shares sessions and exposes exact-session cancellation', async () => {
    const harness = await createController(true);
    const session = await harness.sessions.add('session-1');
    await session.actor.verifyEnvironment('posix', 'unix');
    await expect(harness.controller.share('session-1')).resolves.toMatchObject([
      { id: 'session-1' },
    ]);
    expect(harness.controller.listShared()).toHaveLength(1);

    await expect(
      harness.controller.callTool('synapse_status', { sessionId: 'session-1' }),
    ).resolves.toMatchObject({ status: 'ready' });

    expect(await Promise.resolve(harness.controller.unshare('session-1'))).toEqual([]);
    expect(harness.controller.listShared()).toHaveLength(0);
    await expect(
      harness.controller.callTool('synapse_status', { sessionId: 'session-1' }),
    ).resolves.toMatchObject({ status: 'expired', guidance: '请在桌面端重新共享会话 ID。' });
  });

  it('does not publish a Sharing if its Session closes while subscribing', async () => {
    const { controller, sessions } = await createController();
    const session = await sessions.add('closing');
    try {
      const sharing = controller.share('closing');
      session.remove();
      await expect(sharing).rejects.toThrow(/^SESSION_EXPIRED:/);
      expect(controller.listShared()).toEqual([]);
      expect(session.actor.snapshot.pty).toBe('running');
    } finally {
      await controller.unshareAll();
      session.actor.dispose();
    }
  });

  it('cleans pipelines when the terminal source reports removal', async () => {
    const harness = await createController();
    const session = await harness.sessions.add('session-exit');
    await harness.controller.share('session-exit');
    session.remove();

    expect(harness.controller.listShared()).toHaveLength(0);
    await expect(
      harness.controller.callTool('synapse_status', { sessionId: 'session-exit' }),
    ).resolves.toMatchObject({ status: 'expired' });
  });

  it('cleans Sharing directly when the Session PTY exits', async () => {
    const harness = await createController(true);
    const session = await harness.sessions.add('session-direct-exit');
    await session.actor.verifyEnvironment('posix', 'unix');
    await harness.controller.share('session-direct-exit');

    const pending = harness.controller.callTool('synapse_execute', {
      sessionId: 'session-direct-exit',
      command: 'ls -la',
      expectedContextId: session.actor.snapshot.executionContextId,
    });
    await vi.waitFor(() => expect(session.backend.writes.join('')).toContain('ls -la'));

    session.backend.emitExit(1);
    await flushActorQueue();

    expect(harness.controller.listShared()).toEqual([]);
    await expect(pending).resolves.toMatchObject({
      status: 'unknown',
      retryable: false,
      safeToResubmit: false,
    });
  });

  it('invalidates an approval when Sharing is cancelled before the decision', async () => {
    const harness = await createController();
    const session = await harness.sessions.add('session-approval');
    await session.actor.verifyEnvironment('posix', 'unix');
    await harness.controller.share('session-approval');

    const pending = harness.controller.callTool('synapse_execute', {
      sessionId: 'session-approval',
      command: 'deploy-production.sh',
      expectedContextId: session.actor.snapshot.executionContextId,
    });
    await vi.waitFor(() => expect(harness.queue.current?.sessionId).toBe('session-approval'));
    const approvalId = harness.queue.current?.id ?? '';

    expect(await Promise.resolve(harness.controller.unshare('session-approval'))).toEqual([]);
    expect(harness.controller.decideApproval(approvalId, 'allow_once')).toBe(false);
    await expect(pending).rejects.toThrow(/SESSION_EXPIRED/);
    expect(session.backend.writes).toEqual([]);
  });

  it('interrupts an active external transaction when Sharing is cancelled', async () => {
    const harness = await createController(true);
    const phases: string[] = [];
    harness.controller.onExecution((event) => phases.push(event.phase));
    const session = await harness.sessions.add('session-running');
    await session.actor.verifyEnvironment('posix', 'unix');
    await harness.controller.share('session-running');

    const pending = harness.controller.callTool('synapse_execute', {
      sessionId: 'session-running',
      command: 'ls -la',
      expectedContextId: session.actor.snapshot.executionContextId,
    });
    await vi.waitFor(() => expect(session.backend.writes.join('')).toContain('ls -la'));
    await expect(harness.controller.unshare('session-running')).resolves.toEqual([]);

    await expect(pending).resolves.toMatchObject({
      status: 'unknown',
      retryable: false,
      safeToResubmit: false,
    });
    expect(session.backend.interrupted).toBe(1);
    expect(phases).toEqual(['started', 'finished']);
  });

  it('clears Sharing when the MCP Token is revoked', async () => {
    const harness = await createController(true);
    await harness.sessions.add('session-token');
    await harness.controller.share('session-token');
    expect(harness.controller.listShared()).toHaveLength(1);

    await harness.controller.revokeToken();

    expect(harness.controller.listShared()).toEqual([]);
    await expect(
      harness.controller.callTool('synapse_status', { sessionId: 'session-token' }),
    ).resolves.toMatchObject({ status: 'expired' });
  });

  it('clears Sharing when the MCP Token is regenerated', async () => {
    const harness = await createController(true);
    await harness.sessions.add('session-regenerate');
    await harness.controller.share('session-regenerate');

    await harness.controller.regenerateToken();

    expect(harness.controller.listShared()).toEqual([]);
  });

  it('clears Sharing when the MCP service is disabled', async () => {
    const harness = await createController(true);
    await harness.sessions.add('session-disabled');
    await harness.controller.share('session-disabled');

    await harness.controller.updateSettings({ enabled: false });

    expect(harness.controller.listShared()).toEqual([]);
  });

  it('clears Sharing when the embedded endpoint is replaced', async () => {
    const harness = await createController(true);
    await harness.sessions.add('session-endpoint-replaced');
    await harness.controller.share('session-endpoint-replaced');
    const replacementOperations: string[] = [];

    harness.controller.setEndpoint({
      start: async () => {
        replacementOperations.push('start');
      },
      stop: async () => {
        replacementOperations.push('stop');
      },
    });

    expect(harness.controller.listShared()).toEqual([]);
    await expect(
      harness.controller.callTool('synapse_status', { sessionId: 'session-endpoint-replaced' }),
    ).resolves.toMatchObject({ status: 'expired' });
    await Promise.resolve();
    expect(replacementOperations).toEqual([]);
    expect(harness.serverOperations).toContain('stop');
  });

  it('dispatches the complete interactive chain and exposes its transaction kind', async () => {
    const harness = await createController(true);
    await harness.controller.updateSettings({ approvalMode: 'full' });
    const session = await harness.sessions.add('session-interactive-chain');
    await session.actor.verifyEnvironment('posix', 'unix');
    await harness.controller.share('session-interactive-chain');
    const events: Array<{ phase: string; kind: string }> = [];
    harness.controller.onExecution((event) =>
      events.push({ phase: event.phase, kind: event.kind ?? 'unknown' }),
    );

    const observed = (await harness.controller.callTool('synapse_observe', {
      sessionId: 'session-interactive-chain',
    })) as { executionContextId: string };
    const started = (await harness.controller.callTool('synapse_start_interactive', {
      sessionId: 'session-interactive-chain',
      command: 'sudo su -',
      expectedContextId: observed.executionContextId,
      inputGrantMode: 'one_shot',
    })) as {
      transaction: { id: string; kind: string; status: string };
      inputGrantId: string;
    };
    expect(started.transaction).toMatchObject({ kind: 'interactive', status: 'running' });
    expect(started.inputGrantId).toEqual(expect.any(String));
    expect(
      (await harness.controller.callTool('synapse_status', {
        sessionId: 'session-interactive-chain',
      })) as unknown,
    ).toMatchObject({
      activeTransactionId: started.transaction.id,
      activeTransactionKind: 'interactive',
    });

    const inputResult = (await harness.controller.callTool('synapse_input', {
      sessionId: 'session-interactive-chain',
      transactionId: started.transaction.id,
      inputGrantId: started.inputGrantId,
      inputRequestId: 'controller-input-1',
      text: 'password\n',
    })) as { sent: { textLength: number }; output?: string };
    expect(inputResult.sent.textLength).toBe(9);
    expect(JSON.stringify(inputResult)).not.toContain('password');

    session.backend.emitData('shell$ ');
    await flushActorQueue();
    const afterInput = (await harness.controller.callTool('synapse_observe', {
      sessionId: 'session-interactive-chain',
    })) as { nextCursor: string };
    const finishPromise = harness.controller.callTool('synapse_finish_interactive', {
      sessionId: 'session-interactive-chain',
      transactionId: started.transaction.id,
      observedCursor: afterInput.nextCursor,
    });
    await vi.waitFor(() => expect(session.backend.writes).toHaveLength(3));
    const finishWrite = session.backend.writes[2]!;
    const nonce = /'([A-Za-z0-9-]+)'/.exec(finishWrite)?.[1];
    expect(nonce).toBeDefined();
    session.backend.emitData(`\x1b]777;TA;${nonce};0\x07`);
    await expect(finishPromise).resolves.toMatchObject({
      transaction: { kind: 'interactive', status: 'completed' },
      completion: { confirmed: true, exitCode: 0 },
    });
    expect(events).toEqual([
      { phase: 'started', kind: 'interactive' },
      { phase: 'finished', kind: 'interactive' },
    ]);
    session.actor.dispose();
  });

  it('blocks structured and free writes while an interactive transaction owns the lease', async () => {
    const harness = await createController(true);
    await harness.controller.updateSettings({ approvalMode: 'full' });
    const session = await harness.sessions.add('session-interactive-busy');
    await session.actor.verifyEnvironment('posix', 'unix');
    await harness.controller.share('session-interactive-busy');
    const observed = (await harness.controller.callTool('synapse_observe', {
      sessionId: 'session-interactive-busy',
    })) as { executionContextId: string };
    const started = (await harness.controller.callTool('synapse_start_interactive', {
      sessionId: 'session-interactive-busy',
      command: 'bash -i',
      expectedContextId: observed.executionContextId,
      inputGrantMode: 'bounded',
    })) as { transaction: { id: string } };

    await expect(
      harness.controller.callTool('synapse_execute', {
        sessionId: 'session-interactive-busy',
        command: 'echo must-not-run',
        expectedContextId: session.actor.snapshot.executionContextId,
      }),
    ).rejects.toThrow(/^SESSION_BUSY:/);
    await expect(
      harness.controller.callTool('synapse_input', {
        sessionId: 'session-interactive-busy',
        expectedContextId: session.actor.snapshot.executionContextId,
        inputRequestId: 'free-while-busy',
        keys: ['enter'],
      }),
    ).rejects.toThrow(/^SESSION_BUSY:/);
    expect(session.backend.writes).toEqual(['bash -i\r']);
    await harness.controller.unshare('session-interactive-busy');
    session.actor.dispose();
    void started;
  });

  it('clears interactive executors, grants, and pending handles when the token is revoked', async () => {
    const harness = await createController(true);
    await harness.controller.updateSettings({ approvalMode: 'full' });
    const session = await harness.sessions.add('session-interactive-revoke');
    await session.actor.verifyEnvironment('posix', 'unix');
    await harness.controller.share('session-interactive-revoke');
    const observed = (await harness.controller.callTool('synapse_observe', {
      sessionId: 'session-interactive-revoke',
    })) as { executionContextId: string };
    const pending = harness.controller.callTool('synapse_start_interactive', {
      sessionId: 'session-interactive-revoke',
      command: 'bash -i',
      expectedContextId: observed.executionContextId,
      inputGrantMode: 'bounded',
    });
    await vi.waitFor(() => expect(session.backend.writes).toContain('bash -i\r'));

    await harness.controller.revokeToken();
    await expect(pending).resolves.toMatchObject({ status: 'running' });
    expect(harness.controller.listShared()).toEqual([]);
    expect(session.backend.interrupted).toBe(1);
    await expect(
      harness.controller.callTool('synapse_status', {
        sessionId: 'session-interactive-revoke',
      }),
    ).resolves.toMatchObject({ status: 'expired' });
    session.actor.dispose();
  });

  it('clears Sharing before restarting the endpoint after a port change', async () => {
    const harness = await createController(true);
    await harness.sessions.add('session-endpoint-restart');
    await harness.controller.share('session-endpoint-restart');

    await harness.controller.updateSettings({ port: 5_124 });

    expect(harness.controller.listShared()).toEqual([]);
  });

  it('starts the output history at the Sharing boundary', async () => {
    const harness = await createController(true);
    const session = await harness.sessions.add('session-boundary');
    await session.actor.verifyEnvironment('posix', 'unix');
    session.backend.emitData('before-share\r\n');
    await flushActorQueue();

    await harness.controller.share('session-boundary');
    session.backend.emitData('after-share\r\n');
    await flushActorQueue();

    await expect(
      harness.controller.callTool('synapse_observe', { sessionId: 'session-boundary' }),
    ).resolves.toMatchObject({ output: 'after-share\r\n' });
    session.actor.dispose();
  });

  it('does not capture PTY output queued before the Sharing boundary', async () => {
    const harness = await createController(true);
    const session = await harness.sessions.add('session-boundary-race');
    session.backend.emitData('before-share-queued\r\n');

    await harness.controller.share('session-boundary-race');
    await flushActorQueue();
    session.backend.emitData('after-share\r\n');
    await flushActorQueue();

    await expect(
      harness.controller.callTool('synapse_observe', { sessionId: 'session-boundary-race' }),
    ).resolves.toMatchObject({ output: 'after-share\r\n' });
    session.actor.dispose();
  });

  it('invalidates old output cursors when Sharing is recreated', async () => {
    const harness = await createController(true);
    const session = await harness.sessions.add('session-reshare');
    await harness.controller.share('session-reshare');
    session.backend.emitData('first-sharing\r\n');
    await flushActorQueue();
    const first = (await harness.controller.callTool('synapse_observe', {
      sessionId: 'session-reshare',
    })) as { nextCursor: string };

    await harness.controller.unshare('session-reshare');
    await harness.controller.share('session-reshare');
    session.backend.emitData('second-sharing\r\n');
    await flushActorQueue();

    await expect(
      harness.controller.callTool('synapse_observe', {
        sessionId: 'session-reshare',
        afterCursor: first.nextCursor,
      }),
    ).rejects.toThrow(/^OUTPUT_CURSOR_STALE:/);
    await expect(
      harness.controller.callTool('synapse_observe', { sessionId: 'session-reshare' }),
    ).resolves.toMatchObject({ output: 'second-sharing\r\n' });
    session.actor.dispose();
  });

  it('does not accept a cursor from another Session', async () => {
    const harness = await createController(true);
    const first = await harness.sessions.add('session-one');
    const second = await harness.sessions.add('session-two');
    await harness.controller.share('session-one');
    await harness.controller.share('session-two');
    second.backend.emitData('session-two-output\r\n');
    await flushActorQueue();
    const page = (await harness.controller.callTool('synapse_observe', {
      sessionId: 'session-two',
    })) as { nextCursor: string };

    await expect(
      harness.controller.callTool('synapse_observe', {
        sessionId: 'session-one',
        afterCursor: page.nextCursor,
      }),
    ).rejects.toThrow(/^OUTPUT_CURSOR_STALE:/);
    first.actor.dispose();
    second.actor.dispose();
  });

  it('keeps interactive transactions scoped to the MCP connection', async () => {
    const harness = await createController(true);
    await harness.controller.updateSettings({ approvalMode: 'full' });
    const session = await harness.sessions.add('session-caller-interactive');
    await session.actor.verifyEnvironment('posix', 'unix');
    await harness.controller.share('session-caller-interactive');
    const observed = (await harness.controller.callTool(
      'synapse_observe',
      { sessionId: 'session-caller-interactive' },
      'connection-a',
    )) as { executionContextId: string };
    const started = (await harness.controller.callTool(
      'synapse_start_interactive',
      {
        sessionId: 'session-caller-interactive',
        command: 'bash -i',
        expectedContextId: observed.executionContextId,
        inputGrantMode: 'bounded',
      },
      'connection-a',
    )) as { transaction: { id: string }; inputGrantId: string };

    await expect(
      harness.controller.callTool(
        'synapse_wait',
        {
          sessionId: 'session-caller-interactive',
          transactionId: started.transaction.id,
          timeoutMs: 0,
        },
        'connection-b',
      ),
    ).rejects.toThrow(/^TRANSACTION_NOT_FOUND:/);
    await expect(
      harness.controller.callTool(
        'synapse_interrupt',
        { sessionId: 'session-caller-interactive', transactionId: started.transaction.id },
        'connection-b',
      ),
    ).rejects.toThrow(/^TRANSACTION_NOT_FOUND:/);
    await expect(
      harness.controller.callTool(
        'synapse_input',
        {
          sessionId: 'session-caller-interactive',
          transactionId: started.transaction.id,
          inputGrantId: started.inputGrantId,
          inputRequestId: 'connection-b-input',
          keys: ['enter'],
        },
        'connection-b',
      ),
    ).rejects.toThrow(/^TRANSACTION_NOT_FOUND:/);
    await expect(
      harness.controller.callTool(
        'synapse_finish_interactive',
        {
          sessionId: 'session-caller-interactive',
          transactionId: started.transaction.id,
          observedCursor: observed.executionContextId,
        },
        'connection-b',
      ),
    ).rejects.toThrow(/^TRANSACTION_NOT_FOUND:/);

    expect(session.backend.writes).toEqual(['bash -i\r']);
    expect(session.backend.interrupted).toBe(0);
    await expect(
      harness.controller.callTool(
        'synapse_wait',
        {
          sessionId: 'session-caller-interactive',
          transactionId: started.transaction.id,
          timeoutMs: 0,
        },
        'connection-a',
      ),
    ).resolves.toMatchObject({ status: 'running' });
    session.actor.dispose();
  });

  it('keeps structured transaction handles scoped to the MCP connection', async () => {
    const harness = await createController(true);
    await harness.controller.updateSettings({ approvalMode: 'full' });
    const session = await harness.sessions.add('session-caller-structured');
    await session.actor.verifyEnvironment('posix', 'unix');
    await harness.controller.share('session-caller-structured');
    const observed = (await harness.controller.callTool(
      'synapse_observe',
      { sessionId: 'session-caller-structured' },
      'connection-a',
    )) as { executionContextId: string };
    const executed = (await harness.controller.callTool(
      'synapse_execute',
      {
        sessionId: 'session-caller-structured',
        command: 'ls -la',
        expectedContextId: observed.executionContextId,
      },
      'connection-a',
    )) as { transaction: { id: string } };

    await expect(
      harness.controller.callTool(
        'synapse_wait',
        {
          sessionId: 'session-caller-structured',
          transactionId: executed.transaction.id,
          timeoutMs: 0,
        },
        'connection-b',
      ),
    ).rejects.toThrow(/^TRANSACTION_NOT_FOUND:/);
    await expect(
      harness.controller.callTool(
        'synapse_interrupt',
        { sessionId: 'session-caller-structured', transactionId: executed.transaction.id },
        'connection-b',
      ),
    ).rejects.toThrow(/^TRANSACTION_NOT_FOUND:/);
    expect(session.backend.interrupted).toBe(0);

    await expect(
      harness.controller.callTool(
        'synapse_interrupt',
        { sessionId: 'session-caller-structured', transactionId: executed.transaction.id },
        'connection-a',
      ),
    ).resolves.toMatchObject({ interrupted: true });
    await expect(
      harness.controller.callTool(
        'synapse_wait',
        {
          sessionId: 'session-caller-structured',
          transactionId: executed.transaction.id,
          timeoutMs: 0,
        },
        'connection-b',
      ),
    ).rejects.toThrow(/^TRANSACTION_NOT_FOUND:/);
    session.actor.dispose();
  });

  it('cleans up two independent HTTP callers by their respective connection ids', async () => {
    const { controller, sessions, queue } = await createController(true);
    const a = await sessions.add('first');
    const b = await sessions.add('second');
    const closed: string[] = [];
    const server = new EmbeddedMcpServer({
      getSettings: () => controller.getSettingsSnapshot(),
      callTool: (name, input, _token, callerId, signal) =>
        controller.callTool(name, input, callerId, signal),
      onCallerClosed: (id) => {
        closed.push(id);
        void controller.releaseCaller(id);
      },
    });
    await server.start(0);
    const connect = async (name: string) => {
      const client = new Client({ name, version: '1' });
      const transport = new StreamableHTTPClientTransport(
        new URL(server.status.connectionString!),
        {
          requestInit: {
            headers: { authorization: `Bearer ${controller.getSettingsSnapshot().token}` },
          },
        },
      );
      // SDK 的 sessionId 在初始化前为 undefined，Transport 将其声明为可选属性。
      await client.connect(transport as Transport);
      return { client, transport, id: transport.sessionId };
    };
    const first = await connect('first-client');
    const second = await connect('second-client');
    const run = (client: Client, actor: SessionActor) =>
      client.callTool({
        name: 'synapse_execute',
        arguments: {
          sessionId: actor.snapshot.id,
          command: 'deploy-production.sh',
          expectedContextId: actor.snapshot.executionContextId,
          observationWindowMs: 1,
        },
      });
    try {
      for (const { actor } of [a, b]) {
        await actor.verifyEnvironment('posix', 'unix');
        await controller.share(actor.snapshot.id);
      }
      expect(first.id).toBeTypeOf('string');
      expect(second.id).toBeTypeOf('string');
      expect(first.id).not.toBe(second.id);
      const firstRequest = run(first.client, a.actor).catch(() => undefined);
      await vi.waitFor(() => expect(queue.current?.callerId).toBe(first.id));
      const staleId = queue.current!.id;
      const secondRequest = run(second.client, b.actor);
      await vi.waitFor(() => expect(queue.current?.pendingCount).toBe(1));
      await first.transport.terminateSession();
      await first.client.close();
      await firstRequest;
      await vi.waitFor(() => expect(queue.current?.callerId).toBe(second.id));
      expect(closed).toEqual([first.id]);
      expect(controller.decideApproval(staleId, 'allow_once')).toBe(false);
      expect(controller.decideApproval(queue.current!.id, 'allow_once')).toBe(true);
      expect((await secondRequest).isError).not.toBe(true);
      expect(a.backend.writes).toHaveLength(0);
      expect(b.backend.writes).toHaveLength(1);
      await second.transport.terminateSession();
      await vi.waitFor(() => expect(closed).toEqual([first.id, second.id]));
    } finally {
      queue.cancelAll();
      await Promise.all([first.client.close(), second.client.close()]);
      await server.stop();
      await controller.unshareAll();
      a.actor.dispose();
      b.actor.dispose();
    }
  });

  it('withdraws only the cancelled SDK request and advances the approval queue', async () => {
    const { controller, sessions, queue } = await createController(true);
    const first = await sessions.add('first');
    const second = await sessions.add('second');
    const server = new McpServer({ name: 'test-server', version: '1' });
    const client = new Client({ name: 'test-client', version: '1' });
    const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
    registerMcpTools(
      server,
      {
        getSettings: () => controller.getSettingsSnapshot(),
        callTool: (name, input, _token, callerId, signal) =>
          controller.callTool(name, input, callerId, signal),
      },
      controller.getSettingsSnapshot().token!,
    );
    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      for (const { actor } of [first, second]) {
        await actor.verifyEnvironment('posix', 'unix');
        await controller.share(actor.snapshot.id);
      }
      const run = (actor: SessionActor, signal?: AbortSignal) =>
        client.callTool(
          {
            name: 'synapse_execute',
            arguments: {
              sessionId: actor.snapshot.id,
              command: 'deploy-production.sh',
              expectedContextId: actor.snapshot.executionContextId,
              observationWindowMs: 1,
            },
          },
          undefined,
          signal ? { signal } : {},
        );
      const cancel = new AbortController();
      const pending = run(first.actor, cancel.signal);
      await vi.waitFor(() => expect(queue.current?.sessionId).toBe('first'));
      const oldId = queue.current!.id;
      const other = run(second.actor);
      await vi.waitFor(() => expect(queue.current?.pendingCount).toBe(1));
      cancel.abort();
      await expect(pending).rejects.toThrow();
      await vi.waitFor(() => expect(queue.current?.sessionId).toBe('second'));
      expect(controller.decideApproval(oldId, 'allow_once')).toBe(false);
      expect(controller.decideApproval(queue.current!.id, 'allow_once')).toBe(true);
      expect((await other).isError).not.toBe(true);
      expect(first.backend.writes).toEqual([]);
      expect(second.backend.writes).toHaveLength(1);
      const retry = run(first.actor);
      await vi.waitFor(() => expect(queue.current?.sessionId).toBe('first'));
      controller.decideApproval(queue.current!.id, 'denied');
      expect((await retry).isError).toBe(true);
    } finally {
      queue.cancelAll();
      await controller.unshareAll();
      await client.close();
      await server.close();
      first.actor.dispose();
      second.actor.dispose();
    }
  });

  it.each(['synapse_execute', 'synapse_start_interactive', 'synapse_input'])(
    'checks cancellation after approving %s before dispatch',
    async (name) => {
      const { controller, sessions, queue } = await createController();
      const { actor, backend } = await sessions.add('approved');
      try {
        await actor.verifyEnvironment('posix', 'unix');
        await controller.share('approved');
        const expectedContextId = actor.snapshot.executionContextId;
        const cancel = new AbortController();
        const pending = controller.callTool(
          name,
          {
            sessionId: 'approved',
            expectedContextId,
            ...(name === 'synapse_input'
              ? { inputRequestId: 'input', text: 'x' }
              : name === 'synapse_execute'
                ? { command: 'deploy-production.sh', observationWindowMs: 1 }
                : { command: 'bash -i', inputGrantMode: 'one_shot' }),
          },
          'connection',
          cancel.signal,
        );
        await vi.waitFor(() => expect(queue.current?.sessionId).toBe('approved'));
        expect(controller.decideApproval(queue.current!.id, 'allow_session')).toBe(true);
        cancel.abort();
        await expect(pending).rejects.toThrow(/取消/);
        expect(backend.writes).toHaveLength(0);
        expect(actor.snapshot.executionContextId).toBe(expectedContextId);
      } finally {
        await controller.unshareAll();
        actor.dispose();
      }
    },
  );

  it('releases the current Probe and lease when its request is cancelled', async () => {
    const { controller, sessions, queue } = await createController();
    const { actor, backend } = await sessions.add('probing');
    try {
      await controller.share('probing');
      const input = {
        sessionId: 'probing',
        command: 'pwd',
        expectedContextId: actor.snapshot.executionContextId,
      };
      const abort = new AbortController();
      const result = controller.callTool('synapse_execute', input, 'connection', abort.signal);
      const outcome = vi.fn();
      void result.then(outcome, outcome);
      await vi.waitFor(() => expect(backend.writes).toHaveLength(1));
      abort.abort();
      await vi.waitFor(() => expect(outcome).toHaveBeenCalledOnce());
      await expect(result).rejects.toThrow(/取消/);
      expect(queue.current).toBeUndefined();
      expect(backend.writes).toHaveLength(1);
      const next = new AbortController();
      const retry = controller.callTool('synapse_execute', input, 'connection', next.signal);
      const rejected = expect(retry).rejects.toThrow(/取消/);
      await vi.waitFor(() => expect(backend.writes).toHaveLength(2));
      next.abort();
      await rejected;
    } finally {
      await controller.unshareAll();
      actor.dispose();
    }
  });

  it('cancels a pending approval when its MCP connection closes', async () => {
    const harness = await createController();
    const session = await harness.sessions.add('session-caller-approval');
    await session.actor.verifyEnvironment('posix', 'unix');
    await harness.controller.share('session-caller-approval');
    const pending = harness.controller.callTool(
      'synapse_execute',
      {
        sessionId: 'session-caller-approval',
        command: 'deploy-production.sh',
        expectedContextId: session.actor.snapshot.executionContextId,
      },
      'connection-a',
    );
    await vi.waitFor(() => expect(harness.queue.current?.callerId).toBe('connection-a'));

    await harness.controller.releaseCaller('connection-a');

    await expect(pending).rejects.toThrow(/^SESSION_EXPIRED:/);
    expect(harness.queue.current).toBeUndefined();
    expect(session.backend.writes).toEqual([]);
    session.actor.dispose();
  });

  it('interrupts and releases the active transaction when its MCP connection closes', async () => {
    const harness = await createController(true);
    await harness.controller.updateSettings({ approvalMode: 'full' });
    const session = await harness.sessions.add('session-caller-release');
    await session.actor.verifyEnvironment('posix', 'unix');
    await harness.controller.share('session-caller-release');
    const observed = (await harness.controller.callTool(
      'synapse_observe',
      { sessionId: 'session-caller-release' },
      'connection-a',
    )) as { executionContextId: string };
    const pending = harness.controller.callTool(
      'synapse_execute',
      {
        sessionId: 'session-caller-release',
        command: 'ls -la',
        expectedContextId: observed.executionContextId,
      },
      'connection-a',
    );
    await vi.waitFor(() => expect(session.backend.writes.join('')).toContain('ls -la'));

    await harness.controller.releaseCaller('connection-a');

    await expect(pending).resolves.toMatchObject({ status: 'interrupted' });
    expect(session.backend.interrupted).toBe(1);
    await expect(
      harness.controller.callTool(
        'synapse_status',
        { sessionId: 'session-caller-release' },
        'connection-b',
      ),
    ).resolves.not.toHaveProperty('activeTransactionId');
    session.actor.dispose();
  });
});
