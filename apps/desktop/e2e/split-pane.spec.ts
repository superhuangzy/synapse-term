import { expect, test } from '@playwright/test';

test('splits, focuses, resizes, and closes panes, and resets layout on reload', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?sessions=1');
  await expect(page.locator('[data-pane-id]')).toHaveCount(1);
  await expect(page.locator('#active-terminal-panel .xterm:visible')).toBeVisible();

  // Ctrl+Shift+D：向右拆分，新窗格获得焦点。
  await page.keyboard.press('Control+Shift+D');
  const panes = page.locator('[data-pane-id]');
  await expect(panes).toHaveCount(2);
  await expect(panes.nth(1)).toHaveAttribute('data-focused', 'true');
  await expect(panes.nth(0)).toHaveAttribute('data-focused', 'false');
  await expect(page.locator('.split-pane .terminal-host')).toHaveCount(2);

  // 点击左窗格切换焦点，再用 Ctrl+Alt+方向键移动回来。
  await panes.nth(0).click({ position: { x: 200, y: 200 } });
  await expect(panes.nth(0)).toHaveAttribute('data-focused', 'true');
  await page.keyboard.press('Control+Alt+ArrowRight');
  await expect(panes.nth(1)).toHaveAttribute('data-focused', 'true');

  // 拖拽分隔条调整比例。
  const divider = page.getByRole('separator', { name: '调整左右窗格比例' });
  const ratioBefore = Number(await divider.getAttribute('aria-valuenow'));
  const dividerBox = await divider.boundingBox();
  expect(dividerBox).not.toBeNull();
  expect(dividerBox!.width).toBeGreaterThan(0);
  await page.mouse.move(
    dividerBox!.x + dividerBox!.width / 2,
    dividerBox!.y + dividerBox!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(dividerBox!.x + 220, dividerBox!.y + dividerBox!.height / 2, {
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

  // 布局不持久化：再次拆分后刷新页面回到单窗格。
  await page.keyboard.press('Control+Shift+E');
  await expect(panes).toHaveCount(2);
  await page.reload();
  await expect(page.locator('[data-pane-id]')).toHaveCount(1);
  await expect(page.locator('#active-terminal-panel .xterm:visible')).toBeVisible();
});
