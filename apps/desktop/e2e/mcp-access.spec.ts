import { expect, test } from '@playwright/test';

test('covers approval decisions across the endpoint setup and four resolution paths', async ({
  context,
  page,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?sessions=1');

  await page.getByRole('button', { name: '设置' }).click();
  await page
    .getByRole('navigation', { name: '设置分类' })
    .getByRole('button', { name: /MCP 服务/ })
    .click();
  await page.locator('label').filter({ hasText: '启用本机 MCP 端点' }).locator('input').check();
  await page.getByLabel('托管').check();
  await expect(page.getByLabel('MCP 服务端口')).toHaveValue('4739');
  await page.getByLabel('MCP 服务端口').fill('5123');
  await page.getByLabel('MCP 服务端口').press('Enter');
  const connectionStringInput = page.locator('input[readonly]');
  await expect(connectionStringInput).toHaveValue('http://127.0.0.1:5123/mcp');
  await expect(page.getByLabel('Authorization 请求头', { exact: true })).toContainText('Bearer');
  await page.getByRole('button', { name: '复制连接串' }).click();
  await expect(page.evaluate(() => navigator.clipboard.readText())).resolves.toBe(
    await connectionStringInput.inputValue(),
  );
  await page.getByRole('button', { name: '返回工作区' }).click();

  await page.locator('.session-tab').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: '共享到 MCP' }).click();
  const shareDialog = page.getByRole('dialog', { name: '共享终端会话' });
  const sharePreview = shareDialog.getByLabel('共享提示词预览');
  await expect(sharePreview).toHaveText(
    /先调用 synapse_status[^\n]*等待 Shell 提示符稳定。\n2\. 首次执行前必须调用 synapse_observe[^\n]*只读核对到此为止。[^\n]*\n3\. [^\n]*synapse_execute[^\n]*\n4\. [^\n]*synapse_start_interactive/,
  );
  await expect(sharePreview).not.toContainText('就绪后直接调用');
  await shareDialog.getByRole('button', { name: '复制共享提示词块' }).click();
  const previewText = (await sharePreview.textContent()) ?? '';
  expect([
    ...new Set(
      previewText.match(
        /synapse_(?:status|observe|execute|start_interactive)|executionContextId|expectedContextId/g,
      ),
    ),
  ]).toEqual([
    'synapse_status',
    'synapse_observe',
    'executionContextId',
    'synapse_execute',
    'expectedContextId',
    'synapse_start_interactive',
  ]);
  await expect
    .poll(() =>
      page.evaluate(async () => (await navigator.clipboard.readText()).replace(/\r\n/g, '\n')),
    )
    .toBe(previewText);
  await shareDialog.getByLabel('关闭共享').click();

  await page.evaluate(() => window.__synapseMockMcpApproval?.('deploy-production.sh'));
  let card = page.getByRole('dialog', { name: 'MCP 审批' });
  await card.getByRole('button', { name: '允许一次' }).click();
  const banner = page.getByTestId('external-execution-banner');
  await expect(banner).toContainText('deploy-production.sh');

  await page.evaluate(() => window.__synapseMockMcpApproval?.('deploy-production.sh'));
  card = page.getByRole('dialog', { name: 'MCP 审批' });
  await card.getByRole('button', { name: '本会话内放行该命令' }).click();
  await expect(card).toHaveCount(0);

  await page.evaluate(() => window.__synapseMockMcpApproval?.('deploy-production.sh'));
  await expect(page.getByTestId('external-execution-banner')).toContainText('deploy-production.sh');
  await expect(page.getByRole('dialog', { name: 'MCP 审批' })).toHaveCount(0);

  await page.evaluate(() => window.__synapseMockMcpApproval?.('__denied_command__'));
  card = page.getByRole('dialog', { name: 'MCP 审批' });
  await card.getByRole('button', { name: '拒绝' }).click();
  await expect(card).toHaveCount(0);
  await expect(banner).not.toContainText('__denied_command__');

  await page.evaluate(() => window.__synapseMockMcpApproval?.('__timeout_command__'));
  card = page.getByRole('dialog', { name: 'MCP 审批' });
  await expect(card).toContainText('__timeout_command__');
  await page.evaluate(() => window.__synapseMockMcpTimeout?.());
  await expect(card).toHaveCount(0);
  await expect(banner).not.toContainText('__timeout_command__');
});

test('refreshes MCP status and Sharing after cancellation and token changes', async ({ page }) => {
  await page.goto('/?sessions=1');

  await page.getByRole('button', { name: '设置' }).click();
  await page
    .getByRole('navigation', { name: '设置分类' })
    .getByRole('button', { name: /MCP 服务/ })
    .click();
  await page.getByLabel('启用本机 MCP 端点').check();
  await expect(page.getByText('运行状态：运行中')).toBeVisible();
  await page.getByRole('button', { name: '返回工作区' }).click();

  await page.locator('.session-tab').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: '共享到 MCP' }).click();
  await page.getByRole('dialog', { name: '共享终端会话' }).getByLabel('关闭共享').click();

  await page.getByRole('button', { name: '设置' }).click();
  await page
    .getByRole('navigation', { name: '设置分类' })
    .getByRole('button', { name: /MCP 服务/ })
    .click();
  const workspace = page.getByTestId('settings-workspace');
  await expect(workspace.getByText('session 1')).toBeVisible();
  await workspace.getByRole('button', { name: '取消共享' }).click();
  await expect(workspace.getByText('暂无共享 Session')).toBeVisible();
  await expect(workspace.getByText('运行状态：运行中')).toBeVisible();

  await workspace.getByRole('button', { name: '吊销' }).click();
  await expect(workspace.getByText('运行状态：启动中或端口不可用')).toBeVisible();
  await expect(workspace.getByText('暂无共享 Session')).toBeVisible();
});

test('共享后改为同名，按 ID 后缀只取消第二个 Session 的共享', async ({ page }) => {
  await page.goto('/?sessions=3');
  const tabs = page.getByRole('tab');
  for (const tab of [tabs.first(), tabs.nth(1)]) {
    await tab.click({ button: 'right' });
    await page.getByRole('menuitem', { name: '共享到 MCP' }).click();
    const dialog = page.getByRole('dialog', { name: '共享终端会话' });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }

  await tabs.nth(1).click({ button: 'right' });
  await page.getByRole('menuitem', { name: '重命名' }).click();
  const rename = page.getByRole('dialog', { name: '重命名会话' });
  await rename.getByLabel('名称').fill('session 1');
  await rename.getByRole('button', { name: '保存', exact: true }).click();
  await expect(rename).toHaveCount(0);

  await page.getByRole('button', { name: '设置' }).click();
  await page
    .getByRole('navigation', { name: '设置分类' })
    .getByRole('button', { name: /MCP 服务/ })
    .click();
  const shared = page.getByRole('region', { name: '已共享 Session' });
  await expect(shared.getByText('session 1', { exact: true })).toHaveCount(2);
  await shared.getByRole('button', { name: /取消共享 session 1.*on-1/ }).press('Tab');
  const second = shared.getByRole('button', { name: /取消共享 session 1.*on-2/ });
  await expect(second).toBeFocused();
  await second.press('Enter');
  await expect(shared.getByRole('button')).toHaveAccessibleName('取消共享 session 1');
  await expect(shared.locator('code')).toHaveText(['session-1']);
  await page.getByRole('button', { name: '返回工作区' }).click();
  await expect(tabs).toHaveCount(3);
  await expect(page.locator('.session-tab .session-shared-indicator')).toHaveCount(1);
  await expect(tabs.first().locator('.session-shared-indicator')).toBeVisible();
});

test('shares a session, approves an external call once, and keeps local typing available', async ({
  page,
}) => {
  await page.goto('/?sessions=1&mcpEnabled=true');

  await page.locator('.session-tab').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: '共享到 MCP' }).click();
  const shareDialog = page.getByRole('dialog', { name: '共享终端会话' });
  await expect(shareDialog).toContainText('仅复制裸 ID');
  await shareDialog.getByLabel('关闭共享').click();

  await page.evaluate(() => window.__synapseMockMcpApproval?.('deploy-production.sh'));
  const card = page.getByRole('dialog', { name: 'MCP 审批' });
  await expect(card).toContainText('deploy-production.sh');
  await card.getByRole('button', { name: '允许一次' }).click();

  const banner = page.getByTestId('external-execution-banner');
  await expect(banner).toContainText('deploy-production.sh');
  await page.locator('.xterm-screen:visible').click();
  await page.keyboard.type('local-check');
  await expect(page.locator('.xterm-accessibility-tree:visible')).toContainText('local-check');
});

test('denies an approval without creating the external execution marker', async ({ page }) => {
  await page.goto('/?sessions=1&mcpEnabled=true');
  await expect(page.locator('.xterm-screen:visible')).toBeVisible();

  await page.evaluate(() => window.__synapseMockMcpApproval?.('rm -rf build'));
  const card = page.getByRole('dialog', { name: 'MCP 审批' });
  await expect(card).toContainText('rm -rf build');
  await card.getByRole('button', { name: '拒绝' }).click();

  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('external-execution-banner')).toHaveCount(0);
});

test('keeps light-scheme approval and long external execution status readable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.goto('/?sessions=1&mcpEnabled=true');

  await page.getByRole('button', { name: '设置', exact: true }).click();
  const workspace = page.getByTestId('settings-workspace');
  await workspace.getByRole('button', { name: /外观/ }).click();
  const themeSection = workspace.getByTestId('theme-settings-section');
  await themeSection.getByText('浅色', { exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--background'),
      ),
    )
    .toBe('#ffffff');
  await page.getByRole('button', { name: '返回工作区' }).click();

  const longCommand =
    'npm run deploy -- --environment production --region ap-southeast-1 --confirm --verbose';
  await page.evaluate((command) => window.__synapseMockMcpApproval?.(command), longCommand);
  const approval = page.getByRole('dialog', { name: 'MCP 审批' });
  await expect(approval).toContainText('目标 Session');
  await expect(approval).toContainText('风险理由');
  await expect(approval.locator('pre[aria-label="命令全文"]')).toHaveAttribute(
    'title',
    longCommand,
  );
  await approval.getByRole('button', { name: '允许一次' }).click();

  const banner = page.getByTestId('external-execution-banner');
  await expect(banner).toContainText('外部执行中');
  await expect(banner).toContainText('MCP 外部客户端');
  await expect(banner.locator('.external-execution-command')).toHaveAttribute('title', longCommand);
  const bannerBox = await banner.boundingBox();
  const contentBox = await page.locator('.prototype-terminal-content').boundingBox();
  expect(bannerBox).not.toBeNull();
  expect(contentBox).not.toBeNull();
  expect((bannerBox?.y ?? 0) + (bannerBox?.height ?? 0)).toBeLessThanOrEqual(contentBox?.y ?? 0);
  await expect(page.locator('#active-terminal-panel .xterm:visible')).toBeVisible();

  await page.setViewportSize({ width: 520, height: 820 });
  await expect(banner).toBeVisible();
  await expect(banner.locator('.external-execution-command')).toHaveCSS('white-space', 'normal');
  await expect(page.locator('#active-terminal-panel .xterm:visible')).toBeVisible();
});

test('shows the saved custom colors and safe text fallback in light settings', async ({ page }) => {
  await page.goto('/?sessions=1');
  await page.getByRole('button', { name: '设置', exact: true }).click();
  const workspace = page.getByTestId('settings-workspace');
  await workspace.getByRole('button', { name: /外观/ }).click();
  const themeSection = workspace.getByTestId('theme-settings-section');
  await themeSection.getByText('浅色', { exact: true }).click();
  await themeSection.getByLabel('启用自定义配色').check();
  await themeSection.getByLabel('前景色 输入').fill('#ffffff');

  await expect(themeSection).toContainText('自定义配色对比度不足');
  await expect(themeSection).toContainText('当前界面将使用安全文字色');
  await expect(themeSection.getByLabel('前景色 输入')).toHaveValue('#ffffff');
  await expect
    .poll(() =>
      page.evaluate(() => ({
        foreground: getComputedStyle(document.documentElement).getPropertyValue('--foreground'),
        uiText: getComputedStyle(document.documentElement).getPropertyValue('--ui-text-primary'),
      })),
    )
    .toEqual({ foreground: '#ffffff', uiText: '#09090b' });
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`keeps ShareDialog keyboard actions visible at 600px in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 960, height: 600 });
    await page.goto('/?sessions=1');
    await page.getByRole('button', { name: '设置', exact: true }).click();
    await page
      .getByRole('navigation', { name: '设置分类' })
      .getByRole('button', { name: /外观/ })
      .click();
    await page.getByLabel(colorScheme === 'light' ? '浅色' : '深色').check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
    await page.getByRole('button', { name: '返回工作区' }).click();

    await page.locator('.session-tab').first().click({ button: 'right' });
    await page.getByRole('menuitem', { name: '共享到 MCP' }).click();
    const shareDialog = page.getByRole('dialog', { name: '共享终端会话' });
    await expect(shareDialog).toBeVisible();

    // Primary copy button & unshare button must remain inside the 600px viewport
    const copyButton = shareDialog.getByRole('button', { name: '复制共享提示词块' });
    await expect(copyButton).toBeInViewport({ ratio: 1 });
    await expect(shareDialog.getByRole('button', { name: '取消共享' })).toBeInViewport({
      ratio: 1,
    });

    // Stopped MCP shows shortcut to MCP settings
    const settingsButton = shareDialog.getByRole('button', { name: '前往 MCP 服务设置' });
    await page.keyboard.press('Tab');
    await expect(settingsButton).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(shareDialog.getByLabel('共享提示词预览')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(copyButton).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(shareDialog).toHaveCount(0);

    // Tab now displays Sharing badge and context menu offers in-place unshare
    await expect(page.locator('.session-tab .session-shared-indicator')).toBeVisible();
    await page.locator('.session-tab').first().click({ button: 'right' });
    const menu = page.getByRole('menu', { name: '会话操作菜单' });
    await expect(menu.getByRole('menuitem', { name: '查看共享信息' })).toBeVisible();
    await menu.getByRole('menuitem', { name: '取消共享' }).click();
    await expect(page.locator('.session-tab .session-shared-indicator')).toHaveCount(0);
  });
}
