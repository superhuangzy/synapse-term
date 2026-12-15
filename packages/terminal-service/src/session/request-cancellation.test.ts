import { describe, expect, it, vi } from 'vitest';

import { createFakeTerminalBackend } from '@synapse-term/test-kit';

import { CommandExecutor } from './command-executor.js';
import { InteractiveCommandExecutor } from './interactive-command-executor.js';
import { SessionActor } from './session-actor.js';

async function createHarness() {
  const backend = createFakeTerminalBackend();
  const actor = new SessionActor('session', backend, { title: 'test', terminalType: 'bash' });
  await actor.markPtyRunning();
  await actor.verifyEnvironment('posix', 'unix');
  const structured = new CommandExecutor(actor, { observationWindowMs: 1 });
  const interactive = new InteractiveCommandExecutor(actor);
  const start = (kind: string, signal?: AbortSignal) => {
    const common = { expectedContextId: actor.snapshot.executionContextId, signal };
    return kind === 'structured'
      ? structured.execute({ ...common, command: 'pwd' })
      : interactive.start({ ...common, command: 'bash -i', inputGrantMode: 'one_shot' });
  };
  return {
    actor,
    backend,
    start,
    structured,
    interactive,
    async dispose() {
      await structured.dispose();
      await interactive.clear();
      actor.dispose();
    },
  };
}

describe.each(['structured', 'interactive'] as const)('%s request cancellation', (kind) => {
  it('ends just one wait and keeps the transaction and the other wait alive', async () => {
    const harness = await createHarness();
    try {
      const executor = harness[kind];
      const started = await harness.start(kind);
      const transactionId = started.transaction.id;
      const abort = new AbortController();
      vi.useFakeTimers();
      const baseline = vi.getTimerCount();
      const cancelled = executor.wait({ transactionId, signal: abort.signal });
      const outcome = expect(cancelled).rejects.toMatchObject({ name: 'AbortError' });
      const other = executor.wait({ transactionId });
      expect(vi.getTimerCount()).toBe(baseline + 2);
      abort.abort();
      expect(vi.getTimerCount()).toBe(baseline + 1);
      await outcome;
      expect(executor.get(transactionId)?.status).toBe('running');
      expect(harness.backend.interrupted).toBe(0);
      await executor.interrupt(transactionId);
      await expect(other).resolves.toMatchObject({ status: 'interrupted' });
      expect(harness.backend.writes).toHaveLength(1);
    } finally {
      vi.useRealTimers();
      await harness.dispose();
    }
  });

  it('rejects a cancelled start before the queued PTY write', async () => {
    const harness = await createHarness();
    try {
      const abort = new AbortController();
      const context = harness.actor.snapshot.executionContextId;
      const pending = harness.start(kind, abort.signal);
      abort.abort();
      await expect(pending).rejects.toThrow(/cancelled/);
      expect(harness.backend.writes).toEqual([]);
      expect(harness.actor.snapshot.executionContextId).toBe(context);
      await expect(harness.start(kind)).resolves.toMatchObject({ status: 'running' });
      expect(harness.backend.writes).toHaveLength(1);
    } finally {
      await harness.dispose();
    }
  });
});
