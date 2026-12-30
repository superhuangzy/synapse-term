import { expect, test, type Locator, type Page } from '@playwright/test';

async function openWorkspace(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?sessions=20&stale=10');
  await expect(page.getByRole('tab')).toHaveCount(20);
  await page.getByRole('tab', { name: 'session 11 Git Bash', exact: true }).click();
  const focused = page.locator('[data-focused="true"]');
  await expect(focused).toHaveAttribute('data-session-id', 'session-11');
  const writes = await page.evaluateHandle(() => {
    const events: [string, string][] = [];
    window.__synapseMockTerminalWrite = (id, data) => events.push([id, data]);
    return events;
  });
  return { errors, focused, writes };
}

async function openOverview(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: '全部会话', exact: true }).click();
  await page.getByRole('button', { name: '打开会话总览', exact: true }).click();
  const overview = page.getByRole('complementary', { name: '会话总览' });
  await expect(overview.getByRole('combobox')).toBeFocused();
  return overview;
}

function sessionCheckbox(overview: Locator, number: number): Locator {
  return overview.getByRole('checkbox', {
    name: `勾选 session ${number} session-${number}`,
    exact: true,
  });
}

test('跨筛选只关闭第 2、5、8 项，保留其余 17 项的身份、活动窗格和 Sharing', async ({ page }) => {
  const { errors, focused, writes } = await openWorkspace(page);
  await page.getByRole('tab', { name: 'session 15 Git Bash' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: '共享到 MCP', exact: true }).click();
  const share = page.getByRole('dialog', { name: '共享终端会话' });
  await expect(share).toContainText('session-15');
  await share.getByLabel('关闭共享').click();
  await page.evaluate(() => {
    window.__synapseMockTerminalOutput?.('session-11', 'KEEP_ACTIVE\r\n');
    window.__synapseMockTerminalOutput?.('session-15', 'KEEP_SHARED\r\n');
  });
  const overview = await openOverview(page);
  const ended = overview.getByRole('button', { name: /^已结束 / });
  const shared = overview.getByRole('button', { name: /^已共享 / });
  const status = overview.getByRole('status');
  const trigger = overview.getByRole('button', { name: '关闭已选', exact: true });
  await ended.click();
  await expect(overview.getByRole('option')).toHaveCount(10);
  await expect(overview.getByRole('checkbox')).toHaveCount(0);
  await overview.getByRole('button', { name: '多选', exact: true }).click();
  await expect(trigger).toBeDisabled();
  for (const number of [2, 5, 8]) await sessionCheckbox(overview, number).check();
  await expect(status).toContainText('已选 3（筛选隐藏 0）');
  await overview.getByRole('combobox').fill('session-5');
  await expect(status).toContainText('已选 3（筛选隐藏 2）');
  await expect(sessionCheckbox(overview, 5)).toBeChecked();
  await overview.getByRole('combobox').clear();
  await shared.click();
  await expect(status).toContainText('已选 3（筛选隐藏 3）');
  await expect(sessionCheckbox(overview, 15)).not.toBeChecked();
  await expect(focused).toHaveAttribute('data-session-id', 'session-11');
  await trigger.click();
  const dialog = page.getByRole('alertdialog', { name: '操作确认' });
  const targets = dialog.getByRole('list', { name: '待关闭会话' });
  await expect(dialog.getByRole('button', { name: '取消', exact: true })).toBeFocused();
  await expect(dialog).toContainText('启动或运行中 0 个');
  await expect(targets.locator('code')).toHaveText(['session-2', 'session-5', 'session-8']);
  await page.screenshot({ path: test.info().outputPath('selected-2-5-8.png') });
  await dialog.getByRole('button', { name: '确认关闭', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('tab')).toHaveCount(17);
  await expect(trigger).toBeDisabled();
  await expect(status).toContainText('已选 0');
  await expect(overview.getByRole('option')).toHaveAccessibleName('session 15 Git Bash');
  await expect(overview.getByLabel('有新输出')).toBeVisible();
  await expect(focused).toHaveAttribute('data-session-id', 'session-11');
  await expect(focused.locator('.xterm-rows')).toContainText('KEEP_ACTIVE');
  await ended.click();
  await expect(overview.getByRole('option')).toHaveCount(7);
  await expect(sessionCheckbox(overview, 3)).toBeVisible();
  await overview.getByRole('button', { name: /^全部 / }).click();
  const remaining = [1, 3, 4, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
  await expect(overview.getByRole('checkbox', { checked: false })).toHaveCount(17);
  for (const number of remaining) await expect(sessionCheckbox(overview, number)).toHaveCount(1);
  await overview.getByRole('option', { name: 'session 15 Git Bash' }).click();
  await expect(focused.locator('.xterm-rows')).toContainText('KEEP_SHARED');
  expect(await writes.jsonValue()).toEqual([]);
  expect(errors).toEqual([]);
});

async function expectReachable(button: Locator): Promise<void> {
  await expect(button).toBeInViewport({ ratio: 1 });
  await button.click({ trial: true });
}

for (const mode of ['light', 'dark'] as const) {
  for (const [width, height] of [
    [360, 600],
    [420, 640],
    [1280, 720],
  ] as const) {
    test(`多选长清单键盘滚动、循环及取消归焦 ${mode} ${width}×${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const { errors, focused, writes } = await openWorkspace(page);
      await page.getByRole('button', { name: '设置', exact: true }).click();
      await page.getByRole('radio', { name: mode === 'light' ? '浅色' : '深色' }).check();
      await expect(page.locator('html')).toHaveAttribute('data-theme', mode);
      await page.getByRole('button', { name: '返回工作区' }).click();
      const longName = '需要核对的终端日志'.repeat(8);
      await page.getByRole('tab', { name: 'session 20 Git Bash' }).press('F2');
      const rename = page.getByRole('dialog', { name: '重命名会话' });
      await rename.getByLabel('名称', { exact: true }).fill(longName);
      await rename.getByRole('button', { name: '保存', exact: true }).click();
      const overview = await openOverview(page);
      await overview.getByRole('button', { name: '多选', exact: true }).press('Enter');
      const trigger = overview.getByRole('button', { name: '关闭已选', exact: true });
      const last = overview.getByRole('checkbox', { name: `勾选 ${longName} session-20` });
      for (const number of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
        await sessionCheckbox(overview, number).press('Space');
      }
      await last.press('Space');
      await expect(last).toBeChecked();
      await expect(last).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Tab');
      await expect(overview.getByRole('option').last()).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(last).toBeFocused();
      await expect(overview.getByRole('status')).toContainText('已选 10（筛选隐藏 0）');
      await expectReachable(trigger);
      await trigger.press('Enter');
      const dialog = page.getByRole('alertdialog', { name: '操作确认' });
      const list = dialog.getByRole('list', { name: '待关闭会话' });
      const cancel = dialog.getByRole('button', { name: '取消', exact: true });
      const confirm = dialog.getByRole('button', { name: '确认关闭', exact: true });
      const close = dialog.getByRole('button', { name: '关闭确认对话框' });
      await expect(cancel).toBeFocused();
      await expect(list.getByRole('listitem')).toHaveCount(10);
      await expect(dialog).toContainText('启动或运行中 1 个');
      await expect(list.getByRole('listitem').last()).toContainText('终端运行中');
      await expect(list.getByText('session-20', { exact: true })).not.toBeInViewport();
      await expectReachable(cancel);
      await expectReachable(confirm);
      await page.keyboard.press('Shift+Tab');
      await expect(list).toBeFocused();
      // PageDown 使用原生滚动动画，首帧出现位移时滚动可能仍在进行。
      const pageScroll = await list.evaluateHandle((node) => ({
        finished: new Promise<void>((resolve) =>
          node.addEventListener('scrollend', () => resolve(), { once: true }),
        ),
      }));
      await page.keyboard.press('PageDown');
      await pageScroll.evaluate(({ finished }) => finished);
      await pageScroll.dispose();
      await expect.poll(() => list.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
      await page.keyboard.press('End');
      await expect(list.getByText('session-20', { exact: true })).toBeInViewport({ ratio: 1 });
      await expect(list.getByText(longName, { exact: true })).toBeInViewport({ ratio: 1 });
      expect(
        await list.evaluate((node) => node.scrollWidth - node.clientWidth),
      ).toBeLessThanOrEqual(1);
      await expectReachable(confirm);
      await expectReachable(cancel);
      await page.screenshot({ path: test.info().outputPath(`selected-${mode}-${width}.png`) });
      for (const target of [cancel, confirm, close, list]) {
        await page.keyboard.press('Tab');
        await expect(target).toBeFocused();
      }
      await page.keyboard.press('Shift+Tab');
      await expect(close).toBeFocused();
      await page.keyboard.press('x');
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await expect(overview.getByRole('checkbox', { checked: true })).toHaveCount(10);
      await expect(page.getByRole('tab')).toHaveCount(20);
      await expect(focused).toHaveAttribute('data-session-id', 'session-11');
      expect(await writes.jsonValue()).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}
