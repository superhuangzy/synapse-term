import { expect, it, vi } from 'vitest';
import { WindowsUpdateAdapter } from './windows-update-adapter.js';

const check = vi.hoisted(() => vi.fn());
vi.mock('electron', () => ({ autoUpdater: {} }));
vi.mock('electron-updater', () => ({
  NsisUpdater: class {
    on() {}
    checkForUpdates = check;
  },
}));
vi.mock('./github-release.js', () => ({
  discoverRelease: async () => ({ baseUrl: 'https://example.test/' }),
  releaseBaseUrl: () => '',
}));

it('bounds outstanding native checks after the caller times out and retries after settlement', async () => {
  let settle!: (value: null) => void;
  check
    .mockReturnValueOnce(
      new Promise<null>((resolve) => {
        settle = resolve;
      }),
    )
    .mockResolvedValue(null);
  const engine = new WindowsUpdateAdapter('0.5.1', () => {});
  const abort = new AbortController();
  const first = engine.check(abort.signal);
  await vi.waitFor(() => expect(check).toHaveBeenCalledOnce());
  abort.abort();
  const signal = new AbortController().signal;
  await expect(engine.check(signal)).rejects.toThrow();
  expect(check).toHaveBeenCalledOnce();
  settle(null);
  await expect(first).rejects.toThrow();
  await expect(engine.check(signal)).resolves.toBeNull();
  expect(check).toHaveBeenCalledTimes(2);
});
