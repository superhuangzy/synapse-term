import { expect, test, type Page } from '@playwright/test';

async function openSettings(page: Page): Promise<void> {
  await page.goto('/?sessions=2&updates=available');
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(page.getByRole('heading', { name: '主题模式' })).toBeVisible();
}

test('窄窗首屏可核对三种主题和配色，最大字号下样例显示有效字体、光标和 ANSI 色', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 600 });
  await openSettings(page);
  const modes = page.getByRole('radiogroup', { name: '主题模式' });
  const preview = page.getByRole('figure', { name: '终端配色预览' });
  const toggle = page.getByLabel('启用自定义配色');
  for (const part of [modes, preview, toggle]) {
    await expect(part).toBeInViewport({ ratio: 1 });
  }
  await expect(modes.getByRole('radio', { checked: true })).toHaveAccessibleName('跟随系统');
  await modes.getByRole('radio', { name: '跟随系统' }).press('ArrowLeft');
  await expect(modes.getByRole('radio', { name: '深色' })).toBeChecked();
  await toggle.check();
  await page.getByLabel('强调色 输入').fill('#ffcc11');
  await page.getByLabel('终端字号').fill('26');
  await page.getByLabel('终端字体').selectOption('system-mono');
  const cursor = preview.locator('.theme-preview-cursor');
  await expect(cursor).toHaveCSS('background-color', 'rgb(255, 204, 17)');
  await expect(preview.locator('pre')).toHaveCSS('font-size', '26px');
  await expect(preview.locator('pre')).toHaveCSS('font-family', /Cascadia Mono/);
  await page.getByLabel('光标样式').selectOption('bar');
  await expect(cursor).toHaveCSS('width', '2px');
  await page.getByLabel('光标样式').selectOption('underline');
  await expect(cursor).toHaveCSS('height', '2px');
  await page.getByText('终端文字配色', { exact: true }).click();
  await page.getByLabel('终端文字 亮红 输入').fill('#cc2211');
  await expect(preview.locator('.theme-preview-swatches span').nth(9)).toHaveCSS(
    'background-color',
    'rgb(204, 34, 17)',
  );
  await preview.scrollIntoViewIfNeeded();
  await expect(preview).toBeInViewport({ ratio: 1 });
  expect(await preview.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
});

test('桌面首屏可编辑四项终端外观，分类切换后能查看共享状态和下载更新', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openSettings(page);
  for (const name of ['终端字号', '终端字体', '光标样式', 'Scrollback 上限']) {
    await expect(page.getByLabel(name, { exact: true })).toBeInViewport({ ratio: 1 });
  }
  const navigation = page.getByRole('navigation', { name: '设置分类' });
  await navigation.getByRole('button', { name: 'MCP 服务' }).click();
  await expect(page.getByRole('heading', { name: '已共享 Session' })).toBeInViewport({ ratio: 1 });
  await navigation.getByRole('button', { name: '通用' }).click();
  await expect(page.getByRole('button', { name: '下载更新' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByText('Probe 仍会写入当前 PTY')).toBeInViewport({ ratio: 1 });
});

test('窄窗通用设置的更新入口和诊断开关可达，辅助技术可读取安全说明', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 600 });
  await openSettings(page);
  await page.getByRole('button', { name: '通用', exact: true }).click();
  const updates = page.getByRole('region', { name: '软件更新' });
  await expect(updates.getByRole('status')).toContainText('新版本');
  await expect(updates.getByRole('button', { name: '下载更新' })).toBeInViewport({ ratio: 1 });
  const diagnostic = page.getByLabel('隐藏自动 Probe 回显');
  await expect(diagnostic).toHaveAccessibleDescription(
    /仅控制本地终端 UI.*写入当前 PTY.*远程服务器/,
  );
  await expect(diagnostic).toBeInViewport({ ratio: 1 });
  await diagnostic.press('Space');
  await expect(diagnostic).not.toBeChecked();
  await updates.locator('summary').press('Enter');
  await expect(updates.locator('pre')).toBeVisible();
  expect(await updates.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
});

for (const [width, height] of [
  [1280, 720],
  [360, 600],
] as const) {
  test(`设置 ${width}px 复制 Token 与显示操作相邻，吊销单独成行，审批提示可达`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openSettings(page);
    await page.getByRole('button', { name: 'MCP 服务' }).click();
    await page.getByLabel('启用本机 MCP 端点').check();
    const copy = page.getByRole('button', { name: '复制 Token' });
    const reveal = page.getByRole('button', { name: '显示 Token' });
    const revoke = page.getByRole('button', { name: '吊销' });
    await expect(copy).toBeEnabled();
    await reveal.click();
    const hidden = page.getByRole('button', { name: '隐藏 Token' });
    const copyBox = await copy.boundingBox();
    const revealBox = await hidden.boundingBox();
    const revokeBox = await revoke.boundingBox();
    if (!copyBox || !revealBox || !revokeBox) throw new Error('缺少 Token 操作');
    expect(copyBox.y).toBe(revealBox.y);
    expect(copyBox.y + copyBox.height).toBeLessThan(revokeBox.y);
    await hidden.click();
    await page.getByRole('radio', { name: '完全权限' }).check();
    const warning = page.getByRole('note');
    await warning.scrollIntoViewIfNeeded();
    await expect(warning).toBeInViewport({ ratio: 1 });
    await expect(warning).toContainText('输出仍会经过脱敏');
    const panel = page.getByTestId('settings-topic-content');
    expect(await panel.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
  });

  test(`设置 ${width}px 滚到底部后分类和返回仍可见，键盘切换回到页首`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openSettings(page);
    const navigation = page.getByRole('navigation', { name: '设置分类' });
    const back = page.getByRole('button', { name: '返回工作区' });
    const position = await navigation.boundingBox();
    await page.getByText('终端文字配色', { exact: true }).click();
    await page.getByRole('spinbutton', { name: '终端字号' }).focus();
    await expect(page.getByRole('spinbutton', { name: '终端字号' })).toBeInViewport({ ratio: 1 });
    expect(await navigation.boundingBox()).toEqual(position);
    await expect(back).toBeInViewport({ ratio: 1 });
    const mcp = navigation.getByRole('button', { name: 'MCP 服务' });
    await mcp.press('Enter');
    await expect(mcp).toBeFocused();
    await expect(mcp).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: 'MCP 服务', exact: true })).toBeInViewport({
      ratio: 1,
    });
    await back.click();
    await page.getByRole('button', { name: '设置', exact: true }).click();
    await expect(mcp).toHaveAttribute('aria-current', 'page');
  });
}
