import { expect, test, type Locator, type Page } from '@playwright/test';

async function textContrast(locator: Locator): Promise<number> {
  return locator.evaluate((element) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('缺少颜色测量上下文');
    const surfaces: string[] = [];
    for (let node: Element | null = element; node; node = node.parentElement) {
      surfaces.unshift(getComputedStyle(node).backgroundColor);
    }
    function luminance(...colors: string[]): number {
      context!.clearRect(0, 0, 1, 1);
      for (const color of [...surfaces, ...colors]) {
        context!.fillStyle = color;
        context!.fillRect(0, 0, 1, 1);
      }
      const [r, g, b] = Array.from(context!.getImageData(0, 0, 1, 1).data, (value) => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    }
    const background = luminance();
    const foreground = luminance(getComputedStyle(element).color);
    return (Math.max(background, foreground) + 0.05) / (Math.min(background, foreground) + 0.05);
  });
}

async function openOverview(page: Page) {
  await page.getByRole('button', { name: '全部会话', exact: true }).click();
  await page.getByRole('button', { name: '打开会话总览', exact: true }).click();
  const overview = page.getByRole('complementary', { name: '会话总览' });
  await expect(overview.getByRole('combobox', { name: '搜索总览会话' })).toBeFocused();
  return overview;
}

test('总览连续处理两项后台输出，失效候选不改选，首键只进入明确目标', async ({ page }) => {
  await page.goto('/?sessions=20');
  const focused = page.locator('[data-focused="true"]');
  await expect(focused.locator('.xterm-helper-textarea')).toBeFocused();
  const writes = await page.evaluateHandle(() => {
    const events: { id: string; data: string }[] = [];
    window.__synapseMockTerminalWrite = (id, data) => events.push({ id, data });
    window.__synapseMockTerminalOutput?.('session-1', 'ORIGINAL_OVERVIEW_MARKER\r\n');
    window.__synapseMockTerminalOutput?.('session-19', '后台 B\r\n');
    window.__synapseMockTerminalOutput?.('session-20', '后台 C\r\n');
    return events;
  });
  const overview = await openOverview(page);
  const search = overview.getByRole('combobox');
  await overview.getByRole('button', { name: /^新输出 / }).click();
  await expect(overview.getByRole('option')).toHaveCount(2);
  await expect(overview.getByRole('status')).toHaveText('显示 2 / 20 个会话');
  await search.focus();
  await page.keyboard.down('Enter');
  await expect(focused).toHaveAttribute('data-session-id', 'session-19');
  await expect(focused.locator('.xterm-helper-textarea')).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(overview.getByRole('option')).toHaveCount(1);
  await expect(overview.getByRole('option')).toHaveAccessibleName('session 20 Git Bash');
  await search.focus();
  await search.press('Enter');
  await expect(focused).toHaveAttribute('data-session-id', 'session-19');
  await expect(search).toBeFocused();
  await search.press('ArrowDown');
  await search.press('Enter');
  await expect(focused).toHaveAttribute('data-session-id', 'session-20');
  await expect(overview.getByRole('option')).toHaveCount(0);
  await expect(overview.getByText('没有匹配的会话')).toBeVisible();
  expect(await writes.jsonValue()).toEqual([]);
  await page.keyboard.press('x');
  expect(await writes.jsonValue()).toEqual([{ id: 'session-20', data: 'x' }]);
  await overview.getByRole('button', { name: '重置筛选' }).click();
  await search.fill('session-1');
  await overview.getByRole('option', { name: 'session 1 Git Bash', exact: true }).click();
  await expect(focused.locator('.xterm-rows')).toContainText('ORIGINAL_OVERVIEW_MARKER');
  await expect(overview).toBeVisible();
  for (const size of [
    { width: 1280, height: 720 },
    { width: 420, height: 640 },
    { width: 360, height: 600 },
  ]) {
    await page.setViewportSize(size);
    await expect(overview).toBeVisible();
    await expect(focused).toHaveAttribute('data-session-id', 'session-1');
    await expect(focused.locator('.xterm-rows')).toContainText('ORIGINAL_OVERVIEW_MARKER');
  }
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('button', { name: '返回工作区' }).click();
  await expect(search).toHaveValue('session-1');
  await overview.getByRole('button', { name: '关闭会话总览', exact: true }).click();
  await expect(focused.locator('.xterm-rows')).toContainText('ORIGINAL_OVERVIEW_MARKER');
  await expect(focused.locator('.xterm-helper-textarea')).toBeFocused();
});

test('总览菜单绑定非活动同名 ID，组合 Sharing 与终态筛选并保留分屏', async ({ page }) => {
  await page.goto('/?sessions=4&stale=1');
  const focused = page.locator('[data-focused="true"]');
  await expect(page.getByRole('tab')).toHaveCount(4);
  await page.getByRole('tab').first().click();
  await expect(focused).toHaveAttribute('data-session-id', 'session-1');
  await page.getByRole('tab').last().click({ button: 'right' });
  await page.getByRole('menuitem', { name: '重命名', exact: true }).click();
  const rename = page.getByRole('dialog', { name: '重命名会话' });
  await rename.getByLabel('名称', { exact: true }).fill('session 2');
  await rename.getByRole('button', { name: '保存', exact: true }).click();
  const overview = await openOverview(page);
  const search = overview.getByRole('combobox');
  await search.fill('on-4');
  await expect(overview.getByRole('option')).toHaveCount(1);
  await expect(overview.getByRole('option')).toContainText('on-4');
  await overview.getByRole('button', { name: /^会话操作 / }).click();
  await expect(focused).toHaveAttribute('data-session-id', 'session-1');
  await page.getByRole('menuitem', { name: '共享到 MCP', exact: true }).click();
  const share = page.getByRole('dialog', { name: '共享终端会话' });
  await expect(share).toContainText('session-4');
  await share.getByLabel('关闭共享').click();
  await overview.getByRole('button', { name: /^已共享 / }).click();
  await expect(overview.getByRole('option')).toHaveCount(1);
  await search.clear();
  await expect(overview.getByRole('option')).toHaveCount(1);
  await overview.getByRole('button', { name: /^会话操作 / }).click();
  await page.getByRole('menuitem', { name: '向右并排显示', exact: true }).click();
  await expect(page.locator('[data-pane-id]')).toHaveCount(2);
  await expect(page.getByRole('tab')).toHaveCount(4);
  await expect(focused).toHaveAttribute('data-session-id', 'session-4');
  await overview.getByRole('button', { name: /^会话操作 / }).click();
  await page.getByRole('menuitem', { name: '取消共享', exact: true }).click();
  await expect(overview.getByRole('option')).toHaveCount(0);
  await expect(focused).toHaveAttribute('data-session-id', 'session-4');

  await overview.getByRole('button', { name: /^全部 / }).click();
  await search.fill('on-2');
  await expect(overview.getByRole('option')).toHaveCount(1);
  await overview.getByRole('button', { name: /^会话操作 / }).click();
  await page.getByRole('menuitem', { name: '关闭当前', exact: true }).click();
  const confirmation = page.getByRole('alertdialog');
  await expect(confirmation).toContainText('第 2 个标签「session 2」');
  await confirmation.getByRole('button', { name: '取消', exact: true }).click();
  await expect(focused).toHaveAttribute('data-session-id', 'session-4');
  await expect(page.getByRole('tab')).toHaveCount(4);
  await overview.getByRole('button', { name: /^已结束 / }).click();
  await search.fill('failed');
  await expect(overview.getByRole('option')).toHaveCount(1);
  await search.press('Enter');
  await expect(focused).toHaveAttribute('data-session-id', 'session-1');
  await expect(page.locator('[data-pane-id]')).toHaveCount(2);
  await expect(overview).toBeVisible();
});

for (const mode of ['light', 'dark'] as const) {
  for (const width of [360, 420, 1280]) {
    test('总览空间与视图连续性 ' + mode + ' ' + width, async ({ page }) => {
      await page.setViewportSize({
        width,
        height: width === 1280 ? 720 : width === 420 ? 640 : 600,
      });
      await page.goto('/?sessions=20');
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.getByRole('button', { name: '设置', exact: true }).click();
      await page
        .getByRole('radio', { name: mode === 'light' ? '浅色' : '深色', exact: true })
        .check();
      await expect(page.locator('html')).toHaveAttribute('data-theme', mode);
      await page.getByRole('button', { name: '返回工作区' }).click();
      const workspace = page.locator('main.prototype-workspace');
      const original = await workspace.boundingBox();
      const overview = await openOverview(page);
      const search = overview.getByRole('combobox');
      const bounds = await overview.boundingBox();
      const terminal = await workspace.boundingBox();
      if (!original || !bounds || !terminal) throw new Error('工作区或总览没有可见区域');
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      if (width < 900) {
        expect(terminal.y).toBeGreaterThanOrEqual(bounds.y + bounds.height - 1);
        expect(terminal.width).toBe(original.width);
        expect(terminal.height).toBeGreaterThan(200);
      } else {
        expect(terminal.x).toBeGreaterThanOrEqual(bounds.x + bounds.width - 1);
        expect(bounds.width).toBe(288);
      }
      await search.press('ArrowUp');
      const last = overview.getByRole('option').last();
      await expect(last).toHaveAttribute('data-highlighted', 'true');
      await expect(last).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: test.info().outputPath('overview-' + mode + width + '.png') });
      await search.fill('session-19');
      await page.getByRole('button', { name: '设置', exact: true }).click();
      await page.getByRole('button', { name: '返回工作区' }).click();
      await expect(search).toHaveValue('session-19');
      await expect(overview.getByRole('option')).toHaveCount(1);
      await overview.getByRole('button', { name: '关闭会话总览', exact: true }).click();
      await expect(overview).toHaveCount(0);
      await expect(page.locator('[data-focused="true"] .xterm-helper-textarea')).toBeFocused();
      const restored = await workspace.boundingBox();
      expect(restored?.width).toBe(original.width);
      expect(restored?.height).toBe(original.height);
      await openOverview(page);
      await expect(search).toHaveValue('');
      await expect(overview.getByRole('option')).toHaveCount(20);
      expect(errors).toEqual([]);
    });
  }
}

test('空工作区可打开和关闭总览，新建入口仍可操作', async ({ page }) => {
  await page.goto('/');
  const overview = await openOverview(page);
  await expect(overview.getByText('暂无终端会话')).toBeVisible();
  await overview.getByRole('combobox').press('Escape');
  await expect(overview).toHaveCount(0);
  await expect(page.getByRole('button', { name: '快速新建终端会话' })).toBeFocused();
  await page.getByRole('button', { name: '快速新建终端会话' }).click();
  await expect(page.getByRole('dialog', { name: '新建终端会话' })).toBeVisible();
});

for (const mode of ['light', 'dark'] as const) {
  test('总览自定义配色可读 ' + mode, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 600 });
    await page.goto('/?sessions=2');
    await page.getByRole('button', { name: '设置', exact: true }).click();
    await page
      .getByRole('radio', { name: mode === 'light' ? '浅色' : '深色', exact: true })
      .check();
    await page.getByLabel('启用自定义配色').check();
    const background = mode === 'light' ? '#09090b' : '#fafafa';
    await page.getByLabel('背景色 输入', { exact: true }).fill(background);
    await page
      .getByLabel('前景色 输入', { exact: true })
      .fill(mode === 'light' ? '#fafafa' : '#09090b');
    await page.getByLabel('强调色 输入', { exact: true }).fill('#777777');
    await expect(page.locator('body')).toHaveCSS(
      'background-color',
      mode === 'light' ? 'rgb(9, 9, 11)' : 'rgb(250, 250, 250)',
    );
    await page.getByRole('button', { name: '返回工作区' }).click();
    const overview = await openOverview(page);
    for (const target of [
      overview.getByRole('heading'),
      overview.getByRole('button', { name: /^全部 / }),
      overview.locator('.session-all-title').first(),
      overview.locator('.session-all-status').first(),
    ]) {
      expect(await textContrast(target), await target.innerText()).toBeGreaterThanOrEqual(4.5);
    }
    await overview.getByRole('combobox').fill('不存在的会话');
    expect(await textContrast(overview.getByText('没有匹配的会话'))).toBeGreaterThanOrEqual(4.5);
  });
}

test('总览输入法与覆盖层按键不写入后台终端', async ({ page }) => {
  await page.goto('/?sessions=2&mcpEnabled=true');
  await expect(page.locator('[data-focused="true"] .xterm-helper-textarea')).toBeFocused();
  const writes = await page.evaluateHandle(() => {
    const events: string[] = [];
    window.__synapseMockTerminalWrite = (_id, data) => events.push(data);
    return events;
  });
  const overview = await openOverview(page);
  const search = overview.getByRole('combobox');
  await search.fill('session-2');
  await search.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  await expect(page.locator('[data-focused="true"]')).toHaveAttribute(
    'data-session-id',
    'session-1',
  );
  await search.dispatchEvent('keydown', { key: 'Escape', keyCode: 229 });
  await expect(overview).toBeVisible();
  await overview.getByRole('button', { name: /^会话操作 / }).click();
  await page.getByRole('menuitem', { name: '重命名', exact: true }).click();
  const rename = page.getByRole('dialog', { name: '重命名会话' });
  await rename.getByLabel('名称', { exact: true }).fill('用户输入');
  await page.keyboard.press('Escape');
  await expect(rename).toHaveCount(0);
  await expect(overview).toBeVisible();
  await search.focus();
  await page.evaluate(() => window.__synapseMockMcpApproval?.('overview-approval'));
  const approval = page.getByRole('dialog', { name: 'MCP 审批' });
  await expect(approval.locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(approval).toBeVisible();
  await page.evaluate(() => window.__synapseMockMcpTimeout?.());
  await expect(approval).toHaveCount(0);
  await expect(overview).toBeVisible();
  expect(await writes.jsonValue()).toEqual([]);
});
