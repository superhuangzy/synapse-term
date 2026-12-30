import { expect, test } from '@playwright/test';

test('满额同名会话从右键菜单并排后，终端焦点与原有 Session 对应', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?sessions=20');
  const tabs = page.getByRole('tab');
  const panes = page.locator('[data-pane-id]');
  const menu = page.getByRole('menu', { name: '会话操作菜单' });
  await expect(tabs).toHaveCount(20);
  await expect(panes).toHaveCount(1);
  await expect(panes.first()).toHaveAttribute('data-session-id', 'session-1');
  const originalPane = await panes.first().getAttribute('data-pane-id');
  await tabs.last().click({ button: 'right' });
  await menu.getByRole('menuitem', { name: '重命名' }).click();
  const dialog = page.getByRole('dialog', { name: '重命名会话' });
  await dialog.getByLabel('名称').fill('session 1');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(tabs.first()).toHaveAccessibleName('session 1（ID 后缀 on-1） Git Bash');
  await expect(tabs.last()).toHaveAccessibleName('session 1（ID 后缀 n-20） Git Bash');

  await tabs.last().click({ button: 'right' });
  await menu.getByRole('menuitem', { name: '向右并排显示' }).click();
  await expect(menu).toHaveCount(0);
  await expect(tabs).toHaveCount(20);
  await expect(panes).toHaveCount(2);
  await expect(panes.first()).toHaveAttribute('data-session-id', 'session-1');
  expect(await panes.first().getAttribute('data-pane-id')).toBe(originalPane);
  await expect(panes.last()).toHaveAttribute('data-session-id', 'session-20');
  await expect(panes.last()).toHaveAttribute('data-focused', 'true');
  await expect(panes.last().locator('.xterm-helper-textarea')).toBeFocused();
  await expect(tabs.last()).toHaveAttribute('aria-selected', 'true');

  await tabs.first().click({ button: 'right' });
  await menu.getByRole('menuitem', { name: '聚焦所在窗格' }).click();
  await expect(panes.first().locator('.xterm-helper-textarea')).toBeFocused();
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  await expect(panes).toHaveCount(2);
  await expect(panes.last()).toHaveAttribute('data-session-id', 'session-20');
});
