import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';

const appRoot = fileURLToPath(new URL('../', import.meta.url));

test.skip(!process.env.SYNAPSE_TERM_ELECTRON_E2E, 'real Electron verification is opt-in');

let electronApp: ElectronApplication | undefined;
let page: Page;
let userDataDirectory: string;

async function launch(): Promise<void> {
  electronApp = await _electron.launch({
    args: ['.'],
    cwd: appRoot,
    env: {
      ...process.env,
      SYNAPSE_TERM_USER_DATA_DIR: userDataDirectory,
    },
  });
  page = await electronApp.firstWindow();
  await page.waitForSelector('.prototype-shell');
}

test.beforeAll(async () => {
  userDataDirectory = await mkdtemp(join(tmpdir(), 'synapse-electron-split-'));
  await launch();
});

test.afterAll(async () => {
  await electronApp?.close();
  await rm(userDataDirectory, { recursive: true, force: true });
});

test('真实 Electron：拆分、焦点、关闭窗格与重启复位', async () => {
  // 在真实 PTY 环境中新建一个 Session。
  await page.getByRole('button', { name: '新建终端会话', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '新建终端会话' });
  await dialog.getByRole('button', { name: '创建会话', exact: true }).click();
  const panes = page.locator('[data-pane-id]');
  await expect(page.getByRole('tab')).toHaveCount(1);
  await expect(panes).toHaveCount(1);
  await expect(page.locator('#active-terminal-panel .xterm:visible')).toBeVisible();

  // Ctrl+Shift+D 拆分，新窗格获得焦点并挂载独立终端。
  await page.keyboard.press('Control+Shift+D');
  await expect(panes).toHaveCount(2);
  await expect(page.locator('.split-pane .terminal-host')).toHaveCount(2);
  await expect(panes.nth(1)).toHaveAttribute('data-focused', 'true');

  // 方向键把焦点移回左窗格。
  await page.keyboard.press('Control+Alt+ArrowLeft');
  await expect(panes.nth(0)).toHaveAttribute('data-focused', 'true');

  // 拖拽分隔条调整比例。
  const divider = page.getByRole('separator', { name: '调整左右窗格比例' });
  const ratioBefore = Number(await divider.getAttribute('aria-valuenow'));
  const dividerBox = await divider.boundingBox();
  expect(dividerBox).not.toBeNull();
  await page.mouse.move(
    dividerBox!.x + dividerBox!.width / 2,
    dividerBox!.y + dividerBox!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(dividerBox!.x + 200, dividerBox!.y + dividerBox!.height / 2, {
    steps: 5,
  });
  await page.mouse.up();
  await expect
    .poll(async () => Number(await divider.getAttribute('aria-valuenow')))
    .toBeGreaterThan(ratioBefore);

  // 关闭窗格先确认；取消保持布局，确认后折叠。
  await page.getByRole('button', { name: '关闭窗格' }).click();
  const confirmation = page.getByRole('alertdialog', { name: '操作确认' });
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button', { name: '取消', exact: true }).click();
  await expect(panes).toHaveCount(2);
  await page.getByRole('button', { name: '关闭窗格' }).click();
  await confirmation.getByRole('button', { name: '关闭终端', exact: true }).click();
  await expect(panes).toHaveCount(1);

  // 在嵌套布局关闭右下窗格，首行命令由接管右侧的 PTY 处理。
  await page.keyboard.press('Control+Shift+D');
  await expect(panes.nth(1).locator('.xterm-helper-textarea')).toBeFocused();
  await page.keyboard.press('Control+Shift+E');
  await expect(panes.nth(2).locator('.xterm-helper-textarea')).toBeFocused();
  await page.getByRole('button', { name: '关闭窗格' }).click();
  await confirmation.getByRole('button', { name: '关闭终端', exact: true }).click();
  await expect(panes).toHaveCount(2);
  const marker = 'synapse_nested_focus_check';
  await page.keyboard.type('echo ' + marker);
  await page.keyboard.press('Enter');
  await expect(
    panes
      .nth(1)
      .locator('.xterm-rows > div')
      .filter({ hasText: new RegExp('^' + marker + '$') }),
  ).toHaveCount(1);
  await expect(panes.first().locator('.xterm-rows')).not.toContainText(marker);
  await expect(panes.nth(1).locator('.xterm-helper-textarea')).toBeFocused();

  // 再拆分后真正重启应用，回到单窗格空状态。
  await page.keyboard.press('Control+Shift+E');
  await expect(panes).toHaveCount(3);
  await electronApp?.close();
  await launch();
  await expect(page.locator('[data-pane-id]')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '快速新建终端会话' })).toBeVisible();
});

test('真实 Electron：在首段输出到达前关闭新建的 Session', async () => {
  const result = await page.evaluate(
    async (input) => {
      const { sessions } = window.synapseTerm!;
      const { id } = await sessions.create(input);
      const closed = await sessions.close(id);
      return { closed, remaining: await sessions.list() };
    },
    {
      title: 'silent',
      terminalType: 'Node',
      executable: process.execPath,
      args: ['-e', 'setInterval(() => {}, 1000)'],
      env: {},
      cwd: userDataDirectory,
    },
  );
  expect(result).toEqual({ closed: true, remaining: [] });
});

test('真实 Electron：重命名失败后继续编辑名称', async () => {
  await electronApp?.close();
  await launch();
  await page.getByRole('button', { name: '快速新建终端会话' }).click();
  await page
    .getByRole('dialog', { name: '新建终端会话' })
    .getByRole('button', { name: '创建会话', exact: true })
    .click();
  await expect(page.getByRole('tab')).toHaveCount(1);
  const tab = page.getByRole('tab');
  const dialog = page.getByRole('dialog', { name: '重命名会话' });
  const input = dialog.getByLabel('名称');
  const error = page.getByRole('alertdialog', { name: '运行错误' });
  const longName = '名'.repeat(129);
  for (const dismiss of ['Escape', '知道了', '关闭错误提示']) {
    await tab.press('F2');
    await input.fill(longName);
    await dialog.getByRole('button', { name: '保存', exact: true }).click();
    await expect(error).toBeVisible();
    if (dismiss === 'Escape') {
      await page.keyboard.press('Escape');
    } else {
      await error.getByRole('button', { name: dismiss, exact: true }).click();
    }
    await expect(error).toHaveCount(0);
    await expect(input).toBeFocused();
    await page.keyboard.type('focus_check');
    await expect(input).toHaveValue(longName + 'focus_check');
    await expect(page.locator('.xterm-rows:visible')).not.toContainText('focus_check');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.xterm-helper-textarea:visible')).toBeFocused();
  }
  await tab.press('F2');
  await input.fill('更正后的名称');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(tab).toContainText('更正后的名称');
  await expect(page.locator('.xterm-helper-textarea:visible')).toBeFocused();
});
