import { describe, expect, it, vi } from 'vitest';

import { createFakeTerminalBackend } from '@synapse-term/test-kit';

import type { PtySpawner } from '../shell/pty-adapter.js';
import { SessionManager, SessionResourceError } from './session-manager.js';

class FakePtySpawner implements PtySpawner {
  readonly spawned: ReturnType<typeof createFakeTerminalBackend>[] = [];

  spawn() {
    const backend = createFakeTerminalBackend();
    this.spawned.push(backend);
    return backend;
  }
}

const request = {
  title: '终端',
  terminalType: 'Zsh',
  launch: { executable: '/bin/zsh', args: [], cwd: '/', env: {}, columns: 80, rows: 24 },
};

describe('SessionManager', () => {
  it.each([
    { limit: 1, secondId: 's2', code: 'session_limit_reached' },
    { limit: 2, secondId: 's1', code: 'session_exists' },
  ])('reserves capacity and IDs before spawning ($code)', async ({ limit, secondId, code }) => {
    const spawner = new FakePtySpawner();
    const manager = new SessionManager(spawner, { maxSessions: limit });
    const results = await Promise.allSettled([
      manager.create({ ...request, id: 's1' }),
      manager.create({ ...request, id: secondId }),
    ]);
    expect(results).toMatchObject([
      { status: 'fulfilled' },
      { status: 'rejected', reason: { code } },
    ]);
    expect(spawner.spawned).toHaveLength(1);
    await manager.close('s1');
  });

  it('releases the PTY, ID and slot if the backend fails during initialization', async () => {
    const failed = createFakeTerminalBackend();
    failed.onData = () => {
      throw new Error('subscription failed');
    };
    const spawner = new FakePtySpawner();
    const manager = new SessionManager(
      { spawn: () => (failed.terminated ? spawner.spawn() : failed) },
      { maxSessions: 1 },
    );
    const config = { ...request, id: 's1' };
    await expect(manager.create(config)).rejects.toThrow('subscription failed');
    expect(failed.terminated).toBe(true);
    await manager.create(config);
    expect(manager.activeCount).toBe(1);
    await manager.close(config.id);
  });

  it('creates, lists and closes sessions', async () => {
    const spawner = new FakePtySpawner();
    const manager = new SessionManager(spawner);
    const actor = await manager.create({
      id: 's1',
      title: '终端 1',
      terminalType: 'Zsh',
      launch: {
        executable: '/bin/zsh',
        args: ['-l', '-i'],
        cwd: '/Users/test',
        env: {},
        columns: 80,
        rows: 24,
      },
    });
    expect(manager.activeCount).toBe(1);
    expect(actor.snapshot.pty).toBe('running');
    expect(await manager.close('s1')).toBe(true);
    expect(manager.activeCount).toBe(0);
  });

  it.each([false, true])(
    'shares cleanup between close and shutdown (disposal fails: %s)',
    async (fails) => {
      const backend = createFakeTerminalBackend();
      const terminate = vi.spyOn(backend, 'terminate');
      const failure = new Error('subscription disposal failed');
      const dispose = vi.fn(() => {
        if (fails) throw failure;
      });
      backend.onData = () => ({ dispose });
      const manager = new SessionManager({ spawn: () => backend });
      await manager.create({ ...request, id: 's1' });

      const results = await Promise.allSettled([
        manager.close('s1'),
        manager.close('s1', 'shutdown'),
      ]);

      const expected = fails
        ? { status: 'rejected', reason: failure }
        : { status: 'fulfilled', value: true };
      expect(results).toEqual([expected, expected]);
      expect(terminate).toHaveBeenCalledTimes(1);
      expect(dispose).toHaveBeenCalledTimes(1);
      expect(manager.activeCount).toBe(0);
    },
  );

  it('keeps a reused ID independent of the previous cleanup', async () => {
    const first = createFakeTerminalBackend();
    const next = createFakeTerminalBackend();
    const manager = new SessionManager({ spawn: () => (first.terminated ? next : first) });
    const config = { ...request, id: 's1' };
    let closeNext: Promise<boolean> | undefined;
    first.onData = () => ({
      dispose() {
        closeNext = manager.create(config).then(() => manager.close(config.id));
      },
    });
    await manager.create(config);
    await Promise.all([manager.close(config.id), manager.close(config.id, 'shutdown')]);
    expect(await closeNext).toBe(true);
    expect(next.terminated).toBe(true);
    expect(manager.activeCount).toBe(0);
  });

  it('enforces session limit and duplicate ids', async () => {
    const manager = new SessionManager(new FakePtySpawner(), { maxSessions: 1 });
    await manager.create({
      id: 's1',
      title: 't',
      terminalType: 'Zsh',
      launch: {
        executable: '/bin/zsh',
        args: [],
        cwd: '/',
        env: {},
        columns: 80,
        rows: 24,
      },
    });
    await expect(
      manager.create({
        id: 's2',
        title: 't',
        terminalType: 'Zsh',
        launch: {
          executable: '/bin/zsh',
          args: [],
          cwd: '/',
          env: {},
          columns: 80,
          rows: 24,
        },
      }),
    ).rejects.toBeInstanceOf(SessionResourceError);
  });

  it('keeps sessions visible after the pty exits', async () => {
    const spawner = new FakePtySpawner();
    const manager = new SessionManager(spawner);
    await manager.create({
      id: 's1',
      title: 't',
      terminalType: 'Zsh',
      launch: {
        executable: '/bin/zsh',
        args: [],
        cwd: '/',
        env: {},
        columns: 80,
        rows: 24,
      },
    });
    spawner.spawned[0]?.emitExit(0);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(manager.activeCount).toBe(1);
    expect(manager.get('s1')?.snapshot.pty).toBe('exited');
  });
});
