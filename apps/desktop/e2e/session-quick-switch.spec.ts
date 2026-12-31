import { expect, test, type Page } from '@playwright/test';

function observeTerminalWrites(page: Page) {
  return page.evaluateHandle(() => {
    const received: string[] = [];
    window.__synapseMockTerminalWrite = (_id, data) => received.push(data);
    return received;
  });
}

test('全部会话：末项滚入视野，Enter 选择、Esc 归焦，操作不写入终端', async ({ page }) => {
  await page.setViewportSize({ width: 980, height: 640 });
  await page.goto('/?sessions=20');
  const terminal = page.locator('[data-focused="true"] .xterm-helper-textarea');
  await expect(terminal).toBeFocused();
  const writes = await observeTerminalWrites(page);
  await page.keyboard.press('Control+Shift+O');
  const search = page.getByRole('combobox', { name: '搜索会话' });
  await expect(search).toBeFocused();
  await search.fill('Git Bash');
  const last = page.getByRole('option', { name: 'session 20 Git Bash', exact: true });
  await expect(last).not.toBeInViewport();
  await search.press('ArrowUp');
  await expect(last).toBeInViewport({ ratio: 1 });
  await expect(last).toHaveAttribute('data-highlighted', 'true');
  await expect(search).toBeFocused();
  await expect(page.getByRole('tab', { selected: true })).toHaveAccessibleName(
    'session 1 Git Bash',
  );
  await search.press('Enter');
  await expect(search).toHaveCount(0);
  await expect(page.locator('[data-focused="true"]')).toHaveAttribute(
    'data-session-id',
    'session-20',
  );
  await expect(terminal).toBeFocused();
  await page.keyboard.press('Control+Shift+O');
  await search.fill('没有匹配的名称');
  await search.press('Enter');
  await expect(search).toBeFocused();
  await search.press('Escape');
  await expect(search).toHaveCount(0);
  await expect(page.getByRole('tab', { selected: true })).toBeFocused();
  await expect(page.locator('[data-focused="true"]')).toHaveAttribute(
    'data-session-id',
    'session-20',
  );
  expect(await writes.jsonValue()).toEqual([]);
});

test('从候选或活动标签长按 Enter 只归焦终端，重新按下才输入', async ({ page }) => {
  await page.goto('/?sessions=2');
  const terminal = page.locator('[data-focused="true"] .xterm-helper-textarea');
  await expect(terminal).toBeFocused();
  const writes = await observeTerminalWrites(page);
  await page.keyboard.press('Control+Shift+O');
  const search = page.getByRole('combobox', { name: '搜索会话' });
  await search.press('ArrowDown');
  await page.keyboard.down('Enter');
  await expect(page.locator('[data-session-id="session-2"] .xterm-helper-textarea')).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect(await writes.jsonValue()).toEqual([]);

  await page.keyboard.press('Control+Shift+O');
  await search.press('Escape');
  await expect(page.getByRole('tab', { selected: true })).toBeFocused();
  await page.keyboard.down('Enter');
  await expect(terminal).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect(await writes.jsonValue()).toEqual([]);

  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect(await writes.jsonValue()).toEqual(['\r', '\r']);
});

test('全部会话：辨认同名目标，取消关闭后按 ID 切换', async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 640 });
  await page.goto('/?sessions=2');
  const tabs = page.getByRole('tab');
  await tabs.last().click({ button: 'right' });
  await page.getByRole('menuitem', { name: '重命名' }).click();
  const rename = page.getByRole('dialog', { name: '重命名会话' });
  await rename.getByLabel('名称').fill('session 1');
  await rename.getByRole('button', { name: '保存', exact: true }).click();
  await expect(rename).toHaveCount(0);
  const writes = await observeTerminalWrites(page);

  await page.keyboard.press('Control+Shift+O');
  const list = page.getByRole('dialog', { name: '全部会话' });
  const search = list.getByRole('combobox');
  const second = list.getByRole('option', { name: /session 1.*on-2/ });
  await expect(second.getByText(/on-2/)).toBeInViewport({ ratio: 1 });
  await list.getByRole('button', { name: /关闭 session 1.*on-2/ }).click();
  const confirmation = page.getByRole('alertdialog');
  await expect(confirmation).toContainText('第 2 个标签');
  await confirmation.getByRole('button', { name: '取消' }).click();
  await expect(tabs).toHaveCount(2);
  await expect(page.locator('[data-session-id="session-1"] .xterm-helper-textarea')).toBeFocused();
  await page.keyboard.press('Control+Shift+O');
  await search.fill('on-2');
  await expect(list.getByRole('option')).toHaveCount(1);
  await search.clear();
  await expect(list.getByRole('option')).toHaveText([/on-1/, /on-2/]);
  await search.fill(' SESSION-2 ');
  await expect(list.getByRole('option')).toHaveCount(1);
  await expect(second).toBeVisible();
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  await search.press('Enter');
  await expect(page.locator('[data-focused="true"]')).toHaveAttribute(
    'data-session-id',
    'session-2',
  );
  expect(await writes.jsonValue()).toEqual([]);
});

test('固定入口汇总屏幕外的新输出，查看和移除后逐项清除', async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 640 });
  await page.goto('/?sessions=20&updates=available');
  const all = page.getByRole('button', { name: '全部会话', exact: true });
  const terminal = page.locator('[data-focused="true"] .xterm-helper-textarea');
  await expect(terminal).toBeFocused();
  const originalTitle = '全部会话 (Ctrl+Shift+O)';
  await expect(all).toHaveAccessibleDescription(originalTitle);
  await page.evaluate(() => {
    const emit = window.__synapseMockTerminalOutput;
    if (!emit) throw new Error('缺少终端输出入口');
    emit('session-20', '开始');
    emit('session-20', '继续');
  });
  await expect(page.getByRole('tab').last()).not.toBeInViewport();
  const indicator = all.locator('.session-activity-dot');
  const update = page.getByLabel('有可用更新');
  await expect(indicator).toBeInViewport({ ratio: 1 });
  await expect(update).toBeInViewport({ ratio: 1 });
  await expect(all).toHaveAccessibleDescription(/1 个会话有新输出/);
  await expect(all).toHaveAttribute('title', /1 个会话有新输出/);
  await expect(all).toContainText('20');
  await expect(terminal).toBeFocused();

  await all.click();
  const search = page.getByRole('combobox', { name: '搜索会话' });
  await search.fill('session-20');
  await search.press('Escape');
  await expect(all).toHaveAccessibleDescription(/1 个会话有新输出/);
  await page.evaluate(() => window.__synapseMockTerminalOutput?.('session-19', '后台输出'));
  await expect(all).toHaveAccessibleDescription(/2 个会话有新输出/);
  await page.keyboard.press('Control+Shift+O');
  await search.fill('session-20');
  await search.press('Enter');
  await expect(all).toHaveAccessibleDescription(/1 个会话有新输出/);
  await expect(page.getByRole('tab', { selected: true })).toHaveAccessibleName(
    'session 20 Git Bash',
  );
  await all.click();
  await page.getByRole('dialog').getByRole('button', { name: '关闭 session 19' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '关闭终端' }).click();
  await expect(all).toHaveAccessibleDescription(originalTitle);
  await expect(indicator).toHaveCount(0);
  await expect(update).toBeInViewport({ ratio: 1 });
  await expect(all).toHaveAttribute('title', originalTitle);
  await expect(all).toContainText('19');
});

test('可见分屏无提示，隐藏会话的新输出同时标在标签和列表，查看后清除', async ({ page }) => {
  await page.goto('/?sessions=2');
  const panes = page.locator('[data-pane-id]');
  const selected = page.getByRole('tab', { selected: true });
  await expect(selected).toHaveAccessibleName('session 1 Git Bash');
  await page.keyboard.press('Control+Shift+D');
  await expect(panes).toHaveCount(2);
  const right = page.locator('[data-focused="true"]');
  const secondId = await right.getAttribute('data-session-id');
  if (!secondId) throw new Error('右侧窗格没有绑定 Session');
  const marker = page.getByLabel('有新输出', { exact: true });
  await expect(marker).toHaveCount(0);
  await page.evaluate((id) => {
    const emit = window.__synapseMockTerminalOutput;
    if (!emit) throw new Error('缺少终端输出入口');
    emit('session-1', '左侧');
    emit(id, '右侧');
    for (let i = 0; i < 1000; i++) emit('session-2', `\r后台进度 ${i}`);
  }, secondId);
  const hiddenTab = page.getByRole('tab', { name: 'session 2 Git Bash' });
  await expect(marker).toHaveCount(1);
  await expect(hiddenTab).toHaveAccessibleDescription('终端运行中，有新输出');
  await expect(right).toHaveAttribute('data-session-id', secondId);
  await page.getByRole('button', { name: '全部会话', exact: true }).click();
  const option = page.getByRole('option', { name: 'session 2 Git Bash' });
  await expect(option).toHaveAccessibleDescription('终端运行中，有新输出');
  await expect(marker).toHaveCount(2);
  await option.click();
  await expect(right).toHaveAttribute('data-session-id', 'session-2');
  await expect(hiddenTab).toHaveAccessibleDescription('终端运行中');
  await expect(marker).toHaveCount(0);
});
