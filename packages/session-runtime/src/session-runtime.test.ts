import { describe, expect, it, vi } from 'vitest';

import { createFakeTerminalBackend } from '@synapse-term/test-kit';
import type { LocalShellDescriptor, PtySpawner } from '@synapse-term/terminal-service';

import type { TerminalOutputEvent } from './session-runtime.js';
import { SessionRuntime } from './session-runtime.js';

class FakePtySpawner implements PtySpawner {
  readonly spawned: ReturnType<typeof createFakeTerminalBackend>[] = [];

  spawn() {
    const backend = createFakeTerminalBackend();
    this.spawned.push(backend);
    return backend;
  }
}

const shells: LocalShellDescriptor[] = [
  {
    kind: 'zsh',
    label: 'Zsh',
    available: true,
    source: 'system',
    args: ['-l', '-i'],
    executable: '/bin/zsh',
  },
];

function createRuntime(spawner: FakePtySpawner): SessionRuntime {
  return new SessionRuntime({
    spawner,
    home: '/home/test',
    shellLocator: { list: () => shells } as never,
    version: 'test',
  });
}

const launch = {
  title: '终端 1',
  terminalType: 'Zsh',
  executable: '/bin/zsh',
  args: ['-l', '-i'],
  cwd: '/home/test',
  env: {},
};

async function createSessionWithManualExit() {
  const spawner = new FakePtySpawner();
  const host = createRuntime(spawner);
  const session = await host.createSession(launch);
  const backend = spawner.spawned[0]!;
  const terminate = vi.spyOn(backend, 'terminate').mockImplementation(() => {});
  return { host, session, backend, terminate };
}

describe('SessionRuntime', () => {
  it.each([0, 500, 1_500, 2_500, null])(
    'revokes Sharing on close and waits for exit evidence (delay %s ms)',
    async (delay) => {
      vi.useFakeTimers();
      try {
        const spawner = new FakePtySpawner();
        const host = createRuntime(spawner);
        const { id } = await host.createSession(launch);
        const source = host.getSessionSource();
        const removed = vi.fn();
        source.onRemoved(removed);
        const backend = spawner.spawned[0]!;
        const terminate = vi.spyOn(backend, 'terminate').mockImplementation(() => {
          if (delay === 0) backend.emitExit(0);
          else if (delay !== null) setTimeout(() => backend.emitExit(0), delay);
        });

        const timeoutMs = process.platform === 'win32' ? 2_000 : 1_000;
        const closing = host.closeSession(id);
        const result =
          delay !== null && delay <= timeoutMs
            ? expect(closing).resolves.toBe(true)
            : expect(closing).rejects.toThrow('会话关闭超时');
        expect.soft(source.get(id)).toBeUndefined();
        expect.soft(removed.mock.calls).toEqual([[id]]);
        await Promise.all([result, vi.advanceTimersByTimeAsync(timeoutMs)]);
        if (delay === null || delay > timeoutMs) {
          expect(host.listSessions()).toMatchObject([{ id, pty: 'running' }]);
          expect(source.get(id)).toBeUndefined();
          if (delay === null) {
            terminate.mockImplementation(() => backend.emitExit(0));
          } else {
            await vi.advanceTimersByTimeAsync(delay - timeoutMs);
            expect(host.listSessions()).toMatchObject([{ id, pty: 'exited' }]);
          }
          expect(await host.closeSession(id)).toBe(true);
        }
        expect(terminate).toHaveBeenCalledTimes(delay === null ? 2 : 1);
        expect(host.listSessions()).toEqual([]);
        expect(await host.closeSession(id)).toBe(false);
        expect(removed.mock.calls).toEqual([[id]]);
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it('joins overlapping close requests and ignores duplicate exit notifications', async () => {
    const spawner = new FakePtySpawner();
    const host = createRuntime(spawner);
    const { id } = await host.createSession(launch);
    const removed = vi.fn();
    const changed = vi.fn();
    host.getSessionSource().onRemoved(removed);
    host.onSessionChanged(changed);
    const backend = spawner.spawned[0]!;
    const terminate = vi.spyOn(backend, 'terminate').mockImplementation(() => {
      backend.emitExit(0);
      backend.emitExit(1);
    });
    await expect(Promise.all([host.closeSession(id), host.closeSession(id)])).resolves.toEqual([
      true,
      true,
    ]);
    expect(terminate).toHaveBeenCalledTimes(1);
    expect(removed).toHaveBeenCalledExactlyOnceWith(id);
    expect(changed).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id, pty: 'exited' }));
  });

  it.skipIf(process.platform === 'win32').each([false, true])(
    'waits for POSIX exit evidence after escalation during shutdown (pending close: %s)',
    async (pendingClose) => {
      vi.useFakeTimers();
      try {
        const { host, session, backend, terminate } = await createSessionWithManualExit();
        const { id } = session;
        const removed = vi.fn();
        host.getSessionSource().onRemoved(removed);
        const close = pendingClose
          ? expect(host.closeSession(id)).rejects.toThrow('会话关闭超时')
          : undefined;
        await vi.advanceTimersByTimeAsync(200);
        const settled = vi.fn();
        const shutdown = host.shutdown();
        void shutdown.then(settled, settled);

        await vi.advanceTimersByTimeAsync(800);
        await close;
        await vi.advanceTimersByTimeAsync(1_500);
        expect(settled).not.toHaveBeenCalled();
        expect(host.getSessionSource().get(id)).toBeUndefined();
        backend.emitExit(0, 9);
        await expect(shutdown).resolves.toBeUndefined();
        expect(terminate).toHaveBeenCalledTimes(1);
        expect(removed).toHaveBeenCalledExactlyOnceWith(id);
        expect(host.listSessions()).toEqual([]);
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it('rejects shutdown at the platform deadline when no PTY exit is confirmed', async () => {
    vi.useFakeTimers();
    try {
      const { host, session, backend, terminate } = await createSessionWithManualExit();
      const settled = vi.fn();
      const shutdown = host.shutdown();
      void shutdown.then(settled, settled);
      const deadline = process.platform === 'win32' ? 2_000 : 3_000;
      await vi.advanceTimersByTimeAsync(deadline - 1);
      expect(settled).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      await expect(shutdown).rejects.toThrow('1 个会话未确认退出');
      expect(host.listSessions()).toEqual([session]);

      backend.emitExit(0);
      await host.shutdown();
      expect(host.listSessions()).toEqual([]);
      expect(terminate).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('waits for other Sessions to settle when one termination fails during shutdown', async () => {
    vi.useFakeTimers();
    try {
      const spawner = new FakePtySpawner();
      const host = createRuntime(spawner);
      const first = await host.createSession(launch);
      await host.createSession(launch);
      const [failed, delayed] = spawner.spawned;
      vi.spyOn(failed!, 'terminate').mockImplementationOnce(() => {
        throw new Error('终止失败');
      });
      vi.spyOn(delayed!, 'terminate').mockImplementation(() => {
        setTimeout(() => delayed!.emitExit(0), 500);
      });
      const failure = vi.fn();
      const shuttingDown = host.shutdown().catch(failure);
      await vi.advanceTimersByTimeAsync(499);
      expect(failure).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      await shuttingDown;
      expect(failure).toHaveBeenCalledTimes(1);
      expect(host.listSessions()).toEqual([first]);
      await host.shutdown();
    } finally {
      vi.useRealTimers();
    }
  });

  it('restarts an exited Session at capacity only once, preserving the original on failure', async () => {
    const spawner = new FakePtySpawner();
    const host = new SessionRuntime({ maxSessions: 1, spawner });
    const source = host.getSessionSource();
    const removed = vi.fn();
    source.onRemoved(removed);
    const original = await host.createSession(launch);
    await expect(host.restartSession(original.id, launch)).rejects.toThrow();
    await expect(host.restartSession('missing', launch)).rejects.toThrow();
    expect(spawner.spawned).toHaveLength(1);
    const actor = source.get(original.id)!;
    spawner.spawned[0]!.emitExit(0);
    await actor.waitForExit(1_000);
    const previous = { ...original, pty: 'exited' };
    expect(host.listSessions()).toEqual([previous]);
    await expect(host.createSession(launch)).rejects.toMatchObject({
      code: 'session_limit_reached',
    });

    vi.spyOn(spawner, 'spawn').mockImplementationOnce(() => {
      throw new Error('启动失败');
    });
    await expect(host.restartSession(original.id, launch)).rejects.toThrow('启动失败');
    expect(host.listSessions()).toEqual([previous]);
    const [first, second] = await Promise.allSettled([
      host.restartSession(original.id, launch),
      host.restartSession(original.id, launch),
    ]);
    expect(first.status).toBe('fulfilled');
    expect(second.status).toBe('rejected');
    const [replacement] = host.listSessions();
    expect(host.listSessions()).toHaveLength(1);
    expect(first).toMatchObject({ value: replacement });
    expect(replacement?.pty).toBe('running');
    expect(replacement?.id).not.toBe(original.id);
    expect(removed).toHaveBeenCalledExactlyOnceWith(original.id);
    expect(source.get(original.id)).toBeUndefined();
    expect(spawner.spawned).toHaveLength(2);
    await host.shutdown();
  });

  it('replaces a failed middle Session without disturbing its neighbours', async () => {
    const spawner = new FakePtySpawner();
    const host = new SessionRuntime({ maxSessions: 3, spawner });
    const left = await host.createSession(launch);
    const middle = await host.createSession(launch);
    const right = await host.createSession(launch);
    const source = host.getSessionSource();
    const actor = source.get(middle.id)!;
    const changed = vi.fn();
    host.onSessionChanged(changed);
    spawner.spawned[1]!.emitExit(7);
    spawner.spawned[1]!.emitExit(23);
    await actor.waitForExit(1_000);
    const failed = { ...middle, pty: 'failed', exitCode: 7 };
    expect(changed).toHaveBeenCalledExactlyOnceWith(failed);
    expect(source.get(middle.id)).toBeUndefined();
    expect(host.listSessions()).toEqual([left, failed, right]);
    const renamed = { ...failed, title: '日志' };
    await expect(host.renameSession(middle.id, renamed.title)).resolves.toEqual(renamed);
    vi.spyOn(spawner, 'spawn').mockImplementationOnce(() => {
      throw new Error('启动失败');
    });
    await expect(host.restartSession(middle.id, launch)).rejects.toThrow('启动失败');
    expect(host.listSessions()).toEqual([left, renamed, right]);
    const replacement = await host.restartSession(middle.id, launch);
    expect(replacement).not.toHaveProperty('exitCode');
    expect(host.listSessions()).toEqual([left, replacement, right]);
    await host.shutdown();
  });

  it.each([
    [0, 15],
    [7, 15],
    [Number.NaN, 0],
  ])('omits unreliable PTY exit codes (%s, signal %s)', async (code, signal) => {
    const spawner = new FakePtySpawner();
    const host = createRuntime(spawner);
    const { id } = await host.createSession(launch);
    const actor = host.getSessionSource().get(id)!;
    spawner.spawned[0]!.emitExit(code, signal);
    await actor.waitForExit(1_000);
    expect(host.listSessions()[0]).not.toHaveProperty('exitCode');
    await host.shutdown();
  });

  it('creates, writes, renames and closes a session', async () => {
    const spawner = new FakePtySpawner();
    const host = createRuntime(spawner);
    const created = await host.createSession(launch);
    expect(created).toMatchObject({ title: '终端 1', pty: 'running' });
    expect(host.listSessions()).toHaveLength(1);

    await host.write(created.id, 'ls\r');
    expect(spawner.spawned[0]?.writes).toEqual(['ls\r']);

    const renamed = await host.renameSession(created.id, '工作终端');
    expect(renamed.title).toBe('工作终端');

    expect(await host.closeSession(created.id)).toBe(true);
    expect(host.listSessions()).toHaveLength(0);
  });

  it('applies the latest echo setting when it changes while launching', async () => {
    const spawner = new FakePtySpawner();
    const host = createRuntime(spawner);
    const output = vi.fn();
    host.onTerminalOutput(output);
    const launching = host.createSession(launch);
    await host.setProbeEchoVisibility(false);
    const { id } = await launching;
    host.getSessionSource().get(id)?.suppressInputEcho({ start: '[p:', end: ':e]' });
    spawner.spawned[0]!.emitData('before [p:x:e] after');
    await vi.waitFor(() =>
      expect(output).toHaveBeenCalledWith(
        expect.objectContaining({ data: 'before [p:x:e] after' }),
      ),
    );
    await host.shutdown();
  });

  it('isolates failed listeners from Session changes and output delivery', async () => {
    const spawner = new FakePtySpawner();
    const host = createRuntime(spawner);
    const received = vi.fn();
    const changed = vi.fn();
    const fail = () => {
      throw new Error('test listener');
    };
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      host.onSessionChanged(fail);
      host.onSessionChanged(changed);
      host.onTerminalOutput(fail);
      host.onTerminalOutput(received);
      const session = await host.createSession(launch);
      expect(changed).toHaveBeenCalledWith(session);
      spawner.spawned[0]!.emitData('hello');
      await vi.waitFor(() => expect(received).toHaveBeenCalledOnce());
      expect(errors).toHaveBeenCalledTimes(2);
    } finally {
      await host.shutdown();
      errors.mockRestore();
    }
  });

  it('streams ordered output and reports status', async () => {
    const spawner = new FakePtySpawner();
    const host = createRuntime(spawner);
    const received: TerminalOutputEvent[] = [];
    host.onTerminalOutput((event) => received.push(event));
    await host.createSession({
      title: 't',
      terminalType: 'Zsh',
      executable: '/bin/zsh',
      args: [],
      cwd: '/',
      env: {},
    });
    const backend = spawner.spawned[0];
    expect(backend).toBeDefined();
    backend?.emitData('hello');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(received.map((event) => event.data)).toEqual(['hello']);
    expect(host.status()).toMatchObject({ connected: true, version: 'test', sessions: 1 });
    await host.shutdown();
  });

  it('applies probe echo visibility to the local UI output without changing the Session actor', async () => {
    const spawner = new FakePtySpawner();
    const host = createRuntime(spawner);
    const received: TerminalOutputEvent[] = [];
    host.onTerminalOutput((event) => received.push(event));
    const created = await host.createSession({
      title: 't',
      terminalType: 'PowerShell',
      executable: 'pwsh',
      args: [],
      cwd: '/',
      env: {},
    });
    const actor = host.getSessionSource().get(created.id);
    expect(actor).toBeDefined();
    await actor?.setProbeEchoVisibility(false);
    actor?.suppressInputEcho({ start: '[probe:', end: ':end]' });

    spawner.spawned[0]?.emitData('before [probe:diagnostic:end]after');
    await vi.waitFor(() =>
      expect(received.map((event) => event.data).join('')).toBe(
        'before [probe:diagnostic:end]after',
      ),
    );
    await host.shutdown();
  });
});
