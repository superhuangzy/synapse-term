import { expect, test } from '@playwright/test';

test('短窗口内新建会话的标题和操作保持可见，Tab 可进入表单内容', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 320 });
  await page.goto('/');
  await page.getByRole('button', { name: '新建终端会话', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '新建终端会话' });
  const alias = dialog.getByLabel('Session Alias');
  await expect(alias).toBeFocused();
  await expect(dialog.getByRole('heading')).toBeInViewport({ ratio: 1 });
  await expect(dialog.getByRole('button', { name: '创建会话' })).toBeInViewport({ ratio: 1 });
  await alias.press('Tab');
  await expect(dialog.getByRole('combobox')).toBeFocused();
  await expect(dialog.getByRole('combobox')).toBeInViewport({ ratio: 1 });
  await expect(dialog.getByRole('heading')).toBeInViewport({ ratio: 1 });
});

test('关闭确认时按键留在弹窗，取消后回到原终端', async ({ page }) => {
  await page.goto('/?sessions=1');
  const terminal = page.getByRole('textbox', { name: 'Terminal input' });
  await expect(terminal).toBeFocused();
  await page.evaluate(() => {
    window.__synapseMockTerminalWrite = () => {
      document.body.dataset.backgroundWrite = 'true';
    };
  });
  await page.keyboard.press('Control+w');
  const dialog = page.getByRole('alertdialog', { name: '操作确认' });
  const cancel = dialog.getByRole('button', { name: '取消' });
  const confirm = dialog.getByRole('button', { name: '关闭终端', exact: true });
  const close = dialog.getByRole('button', { name: '关闭确认对话框' });
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(confirm).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('x');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('tab')).toHaveCount(1);
  await expect(terminal).toBeFocused();
  expect(await page.locator('body').getAttribute('data-background-write')).toBeNull();
});
