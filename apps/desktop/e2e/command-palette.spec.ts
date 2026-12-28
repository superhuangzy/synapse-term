import { expect, test } from '@playwright/test';

test('opens the command palette from the terminal, runs search, and returns focus', async ({
  page,
}) => {
  await page.goto('/?sessions=1');
  const terminalInput = page.getByRole('textbox', { name: 'Terminal input' });
  await expect(terminalInput).toBeFocused();

  await page.keyboard.press('Control+Shift+P');
  const palette = page.getByRole('dialog', { name: '命令面板' });
  await expect(palette).toBeVisible();
  const search = palette.getByRole('combobox', { name: '搜索命令' });
  await expect(search).toBeFocused();

  await search.fill('搜索');
  await expect(palette.getByRole('option')).toHaveCount(1);
  await expect(palette.getByRole('option')).toContainText('搜索终端');

  await page.keyboard.press('Enter');
  await expect(palette).toHaveCount(0);
  await expect(page.getByRole('search')).toBeVisible();
  await expect(page.getByLabel('搜索终端输出')).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('search')).toHaveCount(0);
  await expect(terminalInput).toBeFocused();
});

test('方向键滚动命令列表时，静止的鼠标不会改选命令', async ({ page }) => {
  await page.goto('/?sessions=3');
  await expect(page.getByRole('textbox', { name: 'Terminal input' })).toBeFocused();
  await page.keyboard.press('Control+Shift+P');
  const search = page.getByRole('combobox', { name: '搜索命令' });
  const list = page.getByRole('listbox', { name: '命令列表' });
  const selected = list.getByRole('option', { selected: true });
  await list.getByRole('option', { name: /下一个会话/ }).hover();
  await expect(selected).toContainText('下一个会话');
  for (let i = 0; i < 3; i++) await search.press('ArrowUp');
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await expect(selected).toContainText('重置字号');
  await expect(search).toHaveAttribute(
    'aria-activedescendant',
    await selected.evaluate((el) => el.id),
  );
  await search.press('ArrowDown');
  await expect(selected).toContainText('新建会话');
  await expect(selected).toBeInViewport({ ratio: 1 });
  await search.press('Enter');
  await expect(page.getByRole('dialog', { name: '新建终端会话' })).toBeVisible();
});

test('右键、中键和拖出选项松开均不共享，完成点击才共享当前会话', async ({ page }) => {
  await page.goto('/?sessions=1');
  await expect(page.getByRole('textbox', { name: 'Terminal input' })).toBeFocused();
  await page.keyboard.press('Control+Shift+P');
  const search = page.getByRole('combobox', { name: '搜索命令' });
  await search.fill('共享');
  const share = page.getByRole('option', { name: '共享当前会话' });
  const shared = page.getByRole('tab').getByLabel('已共享到 MCP');
  for (const button of ['right', 'middle'] as const) {
    await share.click({ button });
    await expect(search).toBeFocused();
    await expect(shared).toHaveCount(0);
  }
  await share.hover();
  await page.mouse.down();
  await page.mouse.move(5, 5);
  await page.mouse.up();
  await expect(search).toBeFocused();
  await expect(shared).toHaveCount(0);
  await share.click();
  await expect(page.getByRole('dialog', { name: '共享终端会话' })).toBeVisible();
  await expect(shared).toHaveCount(1);
});

test('toggles with the same shortcut and creates a session from the palette', async ({ page }) => {
  await page.goto('/');

  await page.keyboard.press('Control+Shift+P');
  const palette = page.getByRole('dialog', { name: '命令面板' });
  await expect(palette).toBeVisible();
  await page.keyboard.press('Control+Shift+P');
  await expect(palette).toHaveCount(0);

  await page.keyboard.press('Control+Shift+P');
  await palette.getByRole('combobox', { name: '搜索命令' }).fill('新建');
  await page.keyboard.press('Enter');

  await expect(palette).toHaveCount(0);
  const form = page.getByRole('dialog', { name: '新建终端会话' });
  await expect(form).toBeVisible();
  await expect(form.getByLabel('Session Alias')).toBeFocused();
  await form.getByRole('button', { name: '创建会话' }).click();
  await expect(page.getByRole('tab')).toHaveCount(1);
});

test('keeps session commands visible but disabled in an empty workspace', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Control+Shift+P');
  const palette = page.getByRole('dialog', { name: '命令面板' });
  await palette.getByRole('combobox', { name: '搜索命令' }).fill('关闭当前');

  const option = palette.getByRole('option');
  await expect(option).toHaveCount(1);
  await expect(option).toHaveAttribute('aria-disabled', 'true');
  await expect(option).toContainText('当前没有活动 Session');

  await page.keyboard.press('Enter');
  await expect(palette).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);

  await page.keyboard.press('Escape');
  await expect(palette).toHaveCount(0);
});
