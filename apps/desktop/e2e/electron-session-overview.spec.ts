import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { _electron, expect, test, type ElectronApplication } from '@playwright/test';

const appRoot = fileURLToPath(new URL('../', import.meta.url));

test.skip(!process.env.SYNAPSE_TERM_ELECTRON_E2E, 'real Electron verification is opt-in');

test('真实 Electron 在总览和设置返回后按 ID 选择同名 Session，首行只送入目标', async () => {
  const userDataDirectory = await mkdtemp(join(tmpdir(), 'synapse-electron-overview-'));
  let desktop: ElectronApplication | undefined;
  try {
    desktop = await _electron.launch({
      args: ['.'],
      cwd: appRoot,
      env: { ...process.env, SYNAPSE_TERM_USER_DATA_DIR: userDataDirectory },
    });
    const page = await desktop.firstWindow();
    await desktop.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]!.setContentSize(1280, 720);
    });
    const rendererErrors: string[] = [];
    page.on('pageerror', (error) => rendererErrors.push(error.message));
    await page.waitForSelector('.prototype-shell');
    const output = await page.evaluateHandle(() => {
      const events: { sessionId: string; data: string }[] = [];
      const unsubscribe = window.synapseTerm!.terminal.onOutput((event) => events.push(event));
      return { events, unsubscribe };
    });
    const readOutput = (sessionId: string) =>
      output.evaluate(
        (state, id) =>
          state.events
            .filter((event) => event.sessionId === id)
            .map((event) => event.data)
            .join(''),
        sessionId,
      );
    const script = [
      'const readline = require("node:readline");',
      'const label = process.argv[1];',
      'readline.createInterface({ input: process.stdin }).on("line", (line) => {',
      '  const kind = line.startsWith("emit:") ? "OUTPUT" : "INPUT";',
      '  const value = line.startsWith("emit:") ? line.slice(5) : line;',
      '  console.log("OVERVIEW_" + kind + "_" + label + ":" + value);',
      '});',
      'console.log("OVERVIEW_READY_" + label);',
    ].join('\n');
    // 指定本机 Node，真实 PTY 验证不依赖 Windows/macOS 的系统 Shell 发现。
    const sessions = await page.evaluate(
      async ({ script, ...input }) => {
        const api = window.synapseTerm!;
        const first = await api.sessions.create({ ...input, args: ['-e', script, 'A'] });
        const second = await api.sessions.create({ ...input, args: ['-e', script, 'B'] });
        return [first, second];
      },
      {
        title: '同名总览终端',
        terminalType: 'Node',
        executable: process.execPath,
        env: {},
        cwd: userDataDirectory,
        script,
      },
    );
    const [first, second] = sessions;
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    await expect.poll(() => readOutput(first!.id)).toContain('OVERVIEW_READY_A');
    await expect.poll(() => readOutput(second!.id)).toContain('OVERVIEW_READY_B');
    await expect(page.getByRole('tab')).toHaveCount(2);
    await page.getByRole('tab').first().click();
    const focusedPane = page.locator('[data-pane-id][data-focused="true"]');
    const terminal = focusedPane.locator('.xterm-rows');
    await expect(focusedPane).toHaveAttribute('data-session-id', first!.id);
    await expect(terminal).toContainText('OVERVIEW_READY_A');
    const workspace = page.locator('main.prototype-workspace');
    const widthBefore = await workspace.evaluate((element) =>
      Math.round(element.getBoundingClientRect().width),
    );

    await page.evaluate(
      (id) => window.synapseTerm!.terminal.write(id, 'emit:background-output\r'),
      second!.id,
    );
    await expect
      .poll(() => readOutput(second!.id))
      .toContain('OVERVIEW_OUTPUT_B:background-output');
    await page.getByRole('button', { name: '全部会话', exact: true }).click();
    await page.getByRole('button', { name: '打开会话总览', exact: true }).click();
    const overview = page.getByRole('complementary', { name: '会话总览' });
    const search = overview.getByRole('combobox', { name: '搜索总览会话' });
    await expect(search).toBeFocused();
    await expect
      .poll(() =>
        workspace.evaluate((element) => Math.round(element.getBoundingClientRect().width)),
      )
      .toBeLessThan(widthBefore);
    await overview.getByRole('button', { name: /^新输出/ }).click();
    await expect(overview.getByRole('option')).toHaveCount(1);
    await search.fill(second!.id);
    await expect(overview.getByRole('option')).toHaveCount(1);
    await expect(focusedPane).toHaveAttribute('data-session-id', first!.id);
    await search.press('Enter');
    await expect(focusedPane).toHaveAttribute('data-session-id', second!.id);
    await expect(overview).toBeVisible();
    await expect(overview.getByRole('option')).toHaveCount(0);
    await expect(terminal).toContainText('OVERVIEW_READY_B');
    await expect(terminal).toContainText('OVERVIEW_OUTPUT_B:background-output');
    await expect(focusedPane.locator('.xterm-helper-textarea')).toBeFocused();

    // 首行输入经过实际键盘与 xterm，不能用准备输出的 preload 写入替代。
    await page.keyboard.type('first-key');
    await page.keyboard.press('Enter');
    await expect.poll(() => readOutput(second!.id)).toContain('OVERVIEW_INPUT_B:first-key');
    expect(await readOutput(first!.id)).not.toContain('first-key');
    expect((await readOutput(second!.id)).split('OVERVIEW_INPUT_B:first-key')).toHaveLength(2);

    await overview.getByRole('button', { name: /^全部/ }).click();
    await search.fill(first!.id);
    await expect(overview.getByRole('option')).toHaveCount(1);
    await overview.locator('.session-all-row').getByRole('button').click();
    await expect(focusedPane).toHaveAttribute('data-session-id', second!.id);
    await page.getByRole('menuitem', { name: '关闭当前', exact: true }).click();
    const confirmation = page.getByRole('alertdialog', { name: '操作确认' });
    await expect(confirmation).toBeVisible();
    await confirmation.getByRole('button', { name: '取消', exact: true }).click();
    await expect(confirmation).toHaveCount(0);
    await expect(focusedPane).toHaveAttribute('data-session-id', second!.id);
    expect(
      await page.evaluate(async () =>
        (await window.synapseTerm!.sessions.list()).map(({ id }) => id),
      ),
    ).toEqual([first!.id, second!.id]);
    await expect(overview).toBeVisible();
    await expect(terminal).toContainText('OVERVIEW_OUTPUT_B:background-output');

    await overview.getByRole('button', { name: '关闭会话总览', exact: true }).click();
    await expect(overview).toHaveCount(0);
    await expect(focusedPane.locator('.xterm-helper-textarea')).toBeFocused();
    await expect
      .poll(() =>
        workspace.evaluate((element) => Math.round(element.getBoundingClientRect().width)),
      )
      .toBe(widthBefore);
    await expect(terminal).toContainText('OVERVIEW_INPUT_B:first-key');
    await page.getByRole('tab').first().click();
    await expect(focusedPane).toHaveAttribute('data-session-id', first!.id);
    await expect(terminal).toContainText('OVERVIEW_READY_A');
    await expect(terminal).not.toContainText('OVERVIEW_INPUT_B:first-key');
    await test.step('预览有效字号并返回原窗格，再按标签后缀选择另一个 PTY', async () => {
      const paneId = await focusedPane.getAttribute('data-pane-id');
      expect(paneId).toBeTruthy();
      await page.getByRole('button', { name: '设置', exact: true }).click();
      await page.getByLabel('终端字号').fill('18');
      const preview = page.getByRole('figure', { name: '终端配色预览' });
      await expect(preview.locator('pre')).toHaveCSS('font-size', '18px');
      await page.getByRole('button', { name: '返回工作区' }).click();
      await expect(focusedPane).toHaveAttribute('data-pane-id', paneId!);
      await expect(focusedPane).toHaveAttribute('data-session-id', first!.id);
      await expect(terminal).toContainText('OVERVIEW_READY_A');
      await expect(focusedPane.locator('.xterm-helper-textarea')).toBeFocused();
      const target = page.getByRole('tab').last();
      const suffix = await target.locator('.session-tab-id').innerText();
      expect(suffix).toMatch(/^….{4,}$/u);
      expect(second!.id.endsWith(suffix.slice(1))).toBe(true);
      expect(first!.id.endsWith(suffix.slice(1))).toBe(false);
      await expect(target).toHaveAccessibleName(`同名总览终端（ID 后缀 ${suffix.slice(1)}） Node`);
      await target.click();
      await expect(focusedPane).toHaveAttribute('data-session-id', second!.id);
      await expect(terminal).toContainText('OVERVIEW_INPUT_B:first-key');
      await expect(focusedPane.locator('.xterm-helper-textarea')).toBeFocused();
      await page.keyboard.type('after-settings');
      await page.keyboard.press('Enter');
      const line = 'OVERVIEW_INPUT_B:after-settings';
      await expect.poll(() => readOutput(second!.id)).toContain(line);
      await expect(terminal).toContainText(line);
      expect((await readOutput(second!.id)).split(line)).toHaveLength(2);
      expect(await readOutput(first!.id)).not.toContain('after-settings');
      expect(
        await page.evaluate(async () =>
          (await window.synapseTerm!.sessions.list()).map(({ id }) => id),
        ),
      ).toEqual([first!.id, second!.id]);
    });
    expect(rendererErrors).toEqual([]);
    await output.evaluate((state) => state.unsubscribe());
  } finally {
    try {
      await desktop?.close();
    } finally {
      await rm(userDataDirectory, { recursive: true, force: true });
    }
  }
});
