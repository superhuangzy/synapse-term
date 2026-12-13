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
