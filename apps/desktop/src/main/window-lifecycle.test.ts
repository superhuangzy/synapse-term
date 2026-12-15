import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';

import { DesktopLifecycle } from './desktop-lifecycle.js';
import { registerWindowLifecycle } from './electron-window.js';
import { UpdateController } from './updates/update-controller.js';

function fixture(platform: NodeJS.Platform = 'win32') {
  const app = new EventEmitter();
  const quit = vi.fn();
  const show = vi.fn();
  const focus = vi.fn();
  const restore = vi.fn();
  const stopSessions = vi.fn(async (): Promise<void> => undefined);
  const lifecycle = new DesktopLifecycle({
    stopMcp: async () => undefined,
    stopSessions,
  });
  const window = { show, focus, restore, isMinimized: () => true };
  const windows: (typeof window)[] = [];
  const create = vi.fn(() => {
    windows.push(window);
  });
  const options = {
    platform,
    lifecycle,
    findWindow: () => windows[0],
    create,
    quit,
    hasActiveSession: () => true,
  };
  const controls = registerWindowLifecycle(app, options);
  return {
    app,
    windows,
    controls,
    options,
    lifecycle,
    show,
    focus,
    restore,
    create,
    quit,
    stopSessions,
  };
}

describe('desktop window lifetime', () => {
  it.each([
    ['cleanup', 'close-before'],
    ['cleanup', 'close-after'],
    ['cleanup', 'tray'],
    ['installer', 'close-before'],
    ['installer', 'close-after'],
    ['installer', 'tray'],
    ['prepare', 'reopen'],
  ])('handles %s failure with %s without repeating cleanup', async (failure, action) => {
    const { app, controls, lifecycle, quit, stopSessions, create, windows } = fixture();
    const install = vi.fn(async () => {
      throw new Error('installer failed');
    });
    if (failure === 'cleanup') stopSessions.mockRejectedValueOnce(new Error('cleanup failed'));
    const updates = new UpdateController({
      currentVersion: '1.0.0',
      automaticChecks: false,
      saveAutomaticChecks: async () => undefined,
      getSessionIds: () => [],
      shutdownForInstall: () => lifecycle.shutdown(),
      adapter: {
        check: async () => ({ version: '1.1.0', releaseNotes: '' }),
        download: async () => undefined,
        prepare: async () => {
          if (failure === 'prepare') throw new Error('preparation failed');
        },
        install,
        dispose: async () => undefined,
      },
    });
    controls.open();
    updates.onChanged((state) => {
      if (state.error?.stage === 'install') controls.installFailed();
    });
    try {
      const candidate = (await updates.check()).candidate!;
      await updates.download(candidate.id);
      const impact = updates.getInstallImpact(candidate.id);
      const pending = updates.install(candidate.id, impact.confirmationId);
      if (failure === 'prepare') {
        expect((await pending).error?.stage).toBe('prepare');
        expect(lifecycle.closing).toBe(false);
        windows.length = 0;
        app.emit('window-all-closed');
        app.emit('second-instance');
        expect(create).toHaveBeenCalledTimes(2);
        expect(quit).not.toHaveBeenCalled();
        expect(stopSessions).not.toHaveBeenCalled();
        expect(install).not.toHaveBeenCalled();
        return;
      }
      await Promise.resolve();
      expect(lifecycle.closing).toBe(true);
      if (action === 'close-before') {
        windows.length = 0;
        app.emit('window-all-closed');
      }
      controls.quit();
      expect(quit).not.toHaveBeenCalled();
      expect((await pending).error?.stage).toBe('install');
      if (action === 'tray') controls.quit();
      if (action === 'close-after') {
        windows.length = 0;
        app.emit('window-all-closed');
      }
      expect(quit).toHaveBeenCalledOnce();
      controls.quit();
      windows.length = 0;
      app.emit('second-instance');
      app.emit('window-all-closed');
      expect(create).toHaveBeenCalledOnce();
      expect(quit).toHaveBeenCalledOnce();
      expect(stopSessions).toHaveBeenCalledOnce();
      expect(install).toHaveBeenCalledTimes(failure === 'cleanup' ? 0 : 1);
    } finally {
      await updates.dispose();
    }
  });

  it('waits for creation even without a listed Session, and exits if no work remains', async () => {
    const { app, lifecycle, options, quit } = fixture();
    options.hasActiveSession = () => false;
    const creating = lifecycle.createSession(async () => undefined);
    app.emit('window-all-closed');
    expect(quit).not.toHaveBeenCalled();
    await creating;
    app.emit('window-all-closed');
    expect(quit).toHaveBeenCalledOnce();
  });

  it('keeps macOS available for activation without a Session', () => {
    const { app, options, create, quit } = fixture('darwin');
    options.hasActiveSession = () => false;
    app.emit('window-all-closed');
    expect(quit).not.toHaveBeenCalled();
    app.emit('activate');
    expect(create).toHaveBeenCalledOnce();
  });

  it('lets the user cancel, detach or explicitly quit without a Windows tray', () => {
    const { controls, quit } = fixture();
    const prompt = vi.fn<() => 'cancel' | 'detach' | 'quit'>().mockReturnValue('cancel');
    expect(controls.canClose(false, true, prompt)).toBe(true);
    expect(controls.canClose(true, false, prompt)).toBe(true);
    expect(prompt).not.toHaveBeenCalled();
    expect(controls.canClose(true, true, prompt)).toBe(false);
    prompt.mockReturnValue('detach');
    expect(controls.canClose(true, true, prompt)).toBe(true);
    expect(quit).not.toHaveBeenCalled();
    prompt.mockReturnValue('quit');
    expect(controls.canClose(true, true, prompt)).toBe(false);
    expect(quit).toHaveBeenCalledOnce();
  });

  it('does not prompt, reopen or repeat shutdown while installing or quitting', async () => {
    const { app, controls, lifecycle, create, quit } = fixture();
    const prompt = vi.fn(() => 'cancel' as const);
    const shutdown = lifecycle.shutdown();
    app.emit('second-instance');
    app.emit('activate');
    controls.open();
    expect(controls.canClose(true, true, prompt)).toBe(true);
    app.emit('window-all-closed');
    controls.quit();
    controls.quit();
    expect(prompt).not.toHaveBeenCalled();
    expect(quit).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    await shutdown;
  });

  it('keeps active work running, reopens one window, and restores it on repeated launch', () => {
    const { app, controls, create, quit, restore, focus, show } = fixture();
    app.emit('window-all-closed');
    expect(quit).not.toHaveBeenCalled();
    app.emit('second-instance');
    expect(create).toHaveBeenCalledOnce();
    controls.open();
    expect(create).toHaveBeenCalledOnce();
    expect(restore).toHaveBeenCalledOnce();
    expect(show).toHaveBeenCalledOnce();
    expect(focus).toHaveBeenCalledOnce();
  });
});
