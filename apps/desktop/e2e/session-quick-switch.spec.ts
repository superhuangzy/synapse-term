import { expect, test } from '@playwright/test';

test('全部会话：末项滚入视野，Enter 选择、Esc 归焦，操作不写入终端', async ({ page }) => {
  await page.setViewportSize({ width: 980, height: 640 });
  await page.goto('/?sessions=20');
  const terminal = page.locator('[data-focused="true"] .xterm-helper-textarea');
  await expect(terminal).toBeFocused();
  const writes = await page.evaluateHandle(() => {
    const received: string[] = [];
    window.__synapseMockTerminalWrite = (_id, data) => received.push(data);
    return received;
  });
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
