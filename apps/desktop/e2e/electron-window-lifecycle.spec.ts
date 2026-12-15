import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { _electron, expect, test, type ElectronApplication } from '@playwright/test';

const appRoot = fileURLToPath(new URL('../', import.meta.url));
test.skip(!process.env.SYNAPSE_TERM_ELECTRON_E2E, 'real Electron verification is opt-in');

test('closing the last window detaches, a second launch reattaches, and explicit quit clears Sessions', async () => {
  test.setTimeout(60_000);
  const directory = await mkdtemp(join(tmpdir(), 'synapse-window-lifetime-'));
  const env = { ...process.env, SYNAPSE_TERM_USER_DATA_DIR: directory };
  const launch = () => _electron.launch({ args: ['.'], cwd: appRoot, env });
  let desktop: ElectronApplication | undefined;
  try {
    desktop = await launch();
    const executable = await desktop.evaluate(({ app }) => app.getPath('exe'));
    const page = await desktop.firstWindow();
    await page.waitForSelector('.prototype-shell');
    // A file signal lets the PTY produce a known line while no Renderer exists.
    const script = `
      const fs = require('node:fs');
      const watcher = fs.watch('.', (_, file) => {
        if (file !== 'emit') return;
        watcher.close();
        process.stdout.write('ST_DURING_CLOSE\\n', () => fs.writeFileSync('ack', 'sent'));
      });
      process.stdin.on('data', () => console.log('ST_AFTER_OPEN'));
      console.log('ST_BEFORE_CLOSE');
    `;
    const session = await page.evaluate((input) => window.synapseTerm!.sessions.create(input), {
      title: 'window-test',
      terminalType: 'Node',
      executable: process.execPath,
      args: ['-e', script],
      env: {},
      cwd: directory,
    });
    await expect(page.getByRole('tab')).toHaveCount(1);
    await expect(page.locator('.xterm-rows:visible')).toContainText('ST_BEFORE_CLOSE');

    const closed = page.waitForEvent('close');
    await desktop.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
    await closed;
    expect(
      await desktop.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length),
    ).toBe(0);
    await writeFile(join(directory, 'emit'), 'produce output');
    await expect.poll(() => readFile(join(directory, 'ack'), 'utf8').catch(() => '')).toBe('sent');
    const [reopened] = await Promise.all([
      desktop.waitForEvent('window'),
      promisify(execFile)(executable, ['.'], {
        cwd: appRoot,
        env,
        timeout: 15_000,
      }),
    ]);
    await expect(reopened.getByRole('tab')).toHaveCount(1);
    expect(await reopened.evaluate(() => window.synapseTerm!.sessions.list())).toEqual([session]);
    await reopened.evaluate(
      (id) => window.synapseTerm!.terminal.write(id, 'continue\r'),
      session.id,
    );
    const terminal = reopened.locator('.xterm-rows:visible');
    await expect(terminal).toContainText('ST_AFTER_OPEN');
    await expect(terminal).not.toContainText('ST_BEFORE_CLOSE');
    await expect(terminal).not.toContainText('ST_DURING_CLOSE');

    await desktop.close();
    desktop = undefined;
    desktop = await launch();
    const fresh = await desktop.firstWindow();
    await fresh.waitForSelector('.prototype-shell');
    expect(await fresh.evaluate(() => window.synapseTerm!.sessions.list())).toEqual([]);
  } finally {
    await desktop?.close();
    await rm(directory, { recursive: true, force: true });
  }
});
