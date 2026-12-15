import { expect, test } from '@playwright/test';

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
