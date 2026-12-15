import { describe, expect, it } from 'vitest';

import { createFakeTerminalBackend } from '@synapse-term/test-kit';
import { SessionRuntime, type SessionRuntimeOptions } from '@synapse-term/session-runtime';

import { DesktopLifecycle } from './desktop-lifecycle.js';
import { SessionIpcAdapter } from './session-ipc-adapter.js';
import { UpdateController } from './updates/update-controller.js';
import { createDesktopApi } from '../preload/preload-api.js';

type PtySpawner = NonNullable<SessionRuntimeOptions['spawner']>;

class FakePtySpawner implements PtySpawner {
  spawn() {
    return createFakeTerminalBackend();
  }
}

const launch = {
  title: 'local',
  terminalType: 'Zsh',
  executable: '/bin/zsh',
  args: [],
  cwd: '/',
  env: {},
};

function createAdapter(): SessionIpcAdapter {
  const runtime = new SessionRuntime({ spawner: new FakePtySpawner(), home: '/home/test' });
  return new SessionIpcAdapter(
    runtime,
    new DesktopLifecycle({
      stopMcp: async () => undefined,
      stopSessions: () => runtime.shutdown(),
    }),
  );
}

describe('SessionIpcAdapter', () => {
  it('validates both the restart target and launch profile before replacing a Session', async () => {
    const adapter = createAdapter();
    await expect(adapter.handle('sessions:restart', ['', launch])).rejects.toThrow(
      'sessionId is invalid',
    );
    await expect(
      adapter.handle('sessions:restart', ['old', { ...launch, columns: 0 }]),
    ).rejects.toThrow('terminal dimension');
    await expect(
      adapter.handle('sessions:restart', ['old', { ...launch, args: [1] }]),
    ).rejects.toThrow('string array');
  });

  it('reattaches to live output without replaying or requesting an unchanged PTY size', async () => {
    const backend = createFakeTerminalBackend();
    // ConPTY may emit the current screen as fresh data on every resize, even at the same size.
    backend.resize = () => backend.emitData('before/during');
    const runtime = new SessionRuntime({ spawner: { spawn: () => backend } });
    const lifecycle = new DesktopLifecycle({
      stopMcp: async () => undefined,
      stopSessions: () => runtime.shutdown(),
    });
    const adapter = new SessionIpcAdapter(runtime, lifecycle);
    const openWindow = () =>
      createDesktopApi({
        invoke: (channel, ...args) => adapter.handle(channel, args),
        on: (channel, listener) => {
          expect(channel).toBe('terminal:output');
          return runtime.onTerminalOutput(listener);
        },
      });
    const emit = (text: string) =>
      new Promise<void>((resolve) => {
        const stop = runtime.onTerminalOutput(({ data }) => {
          if (data !== text) return;
          stop();
          resolve();
        });
        backend.emitData(text);
      });
    try {
      const first = openWindow();
      const session = await first.sessions.create({ ...launch, columns: 105, rows: 32 });
      const original: string[] = [];
      const detach = first.terminal.onOutput(({ data }) => original.push(data));
      await emit('before');
      detach();
      await emit('during');
      const reopened = openWindow();
      const visible: string[] = [];
      const unsubscribe = reopened.terminal.onOutput(({ sequence, data }) =>
        visible.push(`${sequence}:${data}`),
      );
      expect(await reopened.sessions.list()).toEqual([session]);
      expect(visible).toEqual([]);
      await reopened.terminal.resize(session.id, 105, 32);
      await emit('live');
      expect(original).toEqual(['before']);
      expect(visible).toEqual(['3:live']);
      await reopened.terminal.resize(session.id, 106, 32);
      await emit('next');
      expect(visible).toEqual(['3:live', '4:before/during', '5:next']);
      unsubscribe();
    } finally {
      await lifecycle.shutdown();
    }
  });

  it('accounts for a pending restart in installation confirmation and shutdown at capacity', async () => {
    const previous = createFakeTerminalBackend();
    const replacement = createFakeTerminalBackend();
    const backends = [previous, replacement];
    const runtime = new SessionRuntime({
      maxSessions: 1,
      spawner: { spawn: () => backends.shift()! },
    });
    const lifecycle = new DesktopLifecycle({
      stopMcp: async () => undefined,
      stopSessions: () => runtime.shutdown(),
    });
    const adapter = new SessionIpcAdapter(runtime, lifecycle);
    const api = createDesktopApi({
      invoke: (channel, ...args) => adapter.handle(channel, args),
      on: () => () => undefined,
    });
    const updates = new UpdateController({
      currentVersion: '1.0.0',
      adapter: {
        check: async () => ({ version: '1.0.1', releaseNotes: '' }),
        download: async () => undefined,
        prepare: async () => undefined,
        install: async () => undefined,
        dispose: async () => undefined,
      },
      automaticChecks: false,
      saveAutomaticChecks: async () => undefined,
      getSessionIds: () => adapter.getSessionIdsForInstall(),
      shutdownForInstall: () => lifecycle.shutdown(),
    });
    try {
      const candidate = (await updates.check()).candidate!;
      await updates.download(candidate.id);
      const old = await api.sessions.create(launch);
      expect(adapter.activeSessionIds()).toEqual([old.id]);
      const exited = new Promise<void>((resolve) => {
        runtime.onSessionChanged((session) => {
          if (session.id === old.id && session.pty === 'exited') resolve();
        });
      });
      previous.emitExit(0);
      await exited;
      expect(adapter.activeSessionIds()).toEqual([]);
      const pending = api.sessions.restart(old.id, launch);
      expect(() => updates.getInstallImpact(candidate.id)).toThrow(/正在创建/);
      const next = await pending;
      expect(next.id).not.toBe(old.id);
      expect(await api.sessions.list()).toEqual([next]);
      expect(updates.getInstallImpact(candidate.id).sessionCount).toBe(1);
      const closing = lifecycle.shutdown();
      await expect(api.sessions.restart(next.id, launch)).rejects.toThrow('应用正在退出');
      await expect(api.sessions.create(launch)).rejects.toThrow('应用正在退出');
      await closing;
      expect(replacement.terminated).toBe(true);
    } finally {
      await updates.dispose();
      await lifecycle.shutdown();
    }
  });

  it('rejects channels outside the Desktop session contract', async () => {
    await expect(createAdapter().handle('unknown:channel', [])).rejects.toThrow(/not available/);
  });

  it('validates launch input before asking the runtime to create a PTY', async () => {
    await expect(
      createAdapter().handle('sessions:create', [
        {
          title: 't',
          terminalType: 'Zsh',
          executable: '/bin/zsh',
          args: Array.from({ length: 300 }, () => 'a'),
          cwd: '/',
          env: {},
        },
      ]),
    ).rejects.toThrow();
  });
});
