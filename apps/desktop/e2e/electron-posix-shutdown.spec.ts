import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { _electron, expect, test, type ElectronApplication } from '@playwright/test';

const appRoot = fileURLToPath(new URL('../', import.meta.url));
test.skip(!process.env.SYNAPSE_TERM_ELECTRON_E2E, 'real Electron verification is opt-in');
test.skip(process.platform === 'win32', 'POSIX PTY signal handling');

for (const pendingClose of [false, true]) {
  const scenario = pendingClose ? 'during a pending close' : 'directly';
  test(`quitting ${scenario} terminates a POSIX PTY that ignores SIGHUP and SIGTERM`, async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-posix-shutdown-'));
    const events = () => readFile(join(directory, 'pty-events'), 'utf8').catch(() => '');
    let desktop: ElectronApplication | undefined;
    try {
      desktop = await _electron.launch({
        args: ['.'],
        cwd: appRoot,
        env: { ...process.env, SYNAPSE_TERM_USER_DATA_DIR: directory },
      });
      const page = await desktop.firstWindow();
      await page.waitForSelector('.prototype-shell');
      // 超时自退仅用于回归失败时的清理，正常退出须由应用完成。
      const script = `
        const fs = require('node:fs');
        process.on('SIGHUP', () => {});
        process.on('SIGTERM', () => fs.appendFileSync('pty-events', ' TERM'));
        setTimeout(() => {
          fs.appendFileSync('pty-events', ' EXPIRED');
          process.exit(1);
        }, 10_000);
        fs.writeFileSync('pty-events', String(process.pid));
      `;
      const session = await page.evaluate((input) => window.synapseTerm!.sessions.create(input), {
        title: 'POSIX shutdown',
        terminalType: 'Node',
        executable: process.execPath,
        args: ['-e', script],
        env: {},
        cwd: directory,
      });
      await expect.poll(events).toMatch(/^[1-9][0-9]*$/);
      const pid = Number(await events());
      if (pendingClose) {
        const pending = await page.evaluateHandle((id) => {
          let inFlight = true;
          const settled = () => {
            inFlight = false;
          };
          void window.synapseTerm!.sessions.close(id).then(settled, settled);
          return () => inFlight;
        }, session.id);
        await expect.poll(events).toContain(' TERM');
        expect(await pending.evaluate((isPending) => isPending())).toBe(true);
      }

      const exited = once(desktop.process(), 'exit');
      const started = performance.now();
      await desktop.evaluate(({ app }) => {
        setImmediate(() => app.quit());
      });
      const result = await exited;
      desktop = undefined;
      expect.soft(performance.now() - started).toBeLessThan(5_000);
      expect(result).toEqual([0, null]);
      expect(await events()).toBe(`${pid} TERM`);
      // 信号 0 只检查进程是否仍在，不能对可能已复用的 PID 发终止信号。
      expect(() => process.kill(pid, 0)).toThrow(expect.objectContaining({ code: 'ESRCH' }));
    } finally {
      try {
        await desktop?.close();
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    }
  });
}
