import { expect, test, type Locator, type Page } from '@playwright/test';

async function openWorkspace(
  page: Page,
  mode: 'light' | 'dark',
  options = '',
  sessions = 5,
): Promise<void> {
  await page.goto(`/?sessions=${sessions}${options}`);
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page
    .getByRole('navigation', { name: '设置分类' })
    .getByRole('button', { name: /外观/ })
    .click();
  await page.getByRole('radio', { name: mode === 'light' ? '浅色' : '深色' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', mode);
  await page.getByRole('button', { name: '返回工作区' }).click();
}

// Let Chromium resolve CSS colour spaces and alpha compositing in sRGB. The sampled
// controls have solid fills over their ancestors, with no images behind the text.
async function readControl(control: Locator) {
  return control.evaluate(async (element) => {
    await Promise.all(element.getAnimations().map((animation) => animation.finished));
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    const surfaces: string[] = [];
    for (let node = element.parentElement; node; node = node.parentElement) {
      surfaces.unshift(getComputedStyle(node).backgroundColor);
    }
    const style = getComputedStyle(element);
    function luminance(...fills: string[]): number {
      context.clearRect(0, 0, 1, 1);
      for (const fill of [...surfaces, ...fills]) {
        context.fillStyle = fill;
        context.fillRect(0, 0, 1, 1);
      }
      const [r, g, b] = Array.from(context.getImageData(0, 0, 1, 1).data, (byte) => {
        const value = byte / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const fill = style.backgroundColor;
    const background = luminance(fill);
    return {
      fill,
      text: ratio(luminance(fill, style.color), background),
      boundary: Math.max(
        ratio(background, luminance()),
        ratio(luminance(fill, style.borderColor), luminance()),
      ),
      ring: style.outlineStyle === 'none' ? 0 : ratio(luminance(style.outlineColor), luminance()),
      ringWidth: Number.parseFloat(style.outlineWidth),
    };
  });
}

async function expectActionStates(page: Page, button: Locator): Promise<void> {
  await expect(button).toBeEnabled();
  await page.mouse.move(0, 0);
  const rest = await readControl(button);
  await button.hover();
  const hover = await readControl(button);
  await page.mouse.down();
  const pressed = await readControl(button);
  // Release in the surrounding action row. Releasing on a modal backdrop can dismiss it.
  const box = await button.boundingBox();
  if (!box) throw new Error('Expected a visible action');
  await page.mouse.move(box.x + box.width / 2, box.y - 3);
  await page.mouse.up();
  await button.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(button).toBeFocused();
  const focused = await readControl(button);
  for (const state of [rest, hover, pressed, focused]) {
    expect.soft(state.text).toBeGreaterThanOrEqual(4.5);
    expect.soft(state.boundary).toBeGreaterThanOrEqual(3);
  }
  expect.soft(pressed.fill).not.toBe(hover.fill);
  expect.soft(focused.ringWidth).toBeGreaterThanOrEqual(2);
  expect.soft(focused.ring).toBeGreaterThanOrEqual(3);
}

test('uses the bundled UI fonts and keeps compact pane tools distinct from search', async ({
  page,
}) => {
  await openWorkspace(page, 'light');
  const tab = page.getByRole('tab').first();
  await expect(tab).toHaveCSS(
    'font-family',
    /Inter, ["']?Noto Sans SC["']?, system-ui, sans-serif/,
  );
  const toolbar = page.getByRole('toolbar', { name: '窗格操作' });
  await page.keyboard.press('Control+f');
  const search = page.getByRole('search');
  const tools = toolbar.getByRole('button');
  await expect(tools).toHaveCount(3);
  for (const button of await tools.all()) {
    const size = await button.boundingBox();
    expect(size?.width).toBeGreaterThanOrEqual(28);
    expect(size?.height).toBeGreaterThanOrEqual(28);
  }
  const bar = await toolbar.boundingBox();
  const query = await search.boundingBox();
  if (!bar || !query) throw new Error('Expected both the toolbar and search controls');
  expect(query.y - bar.y - bar.height).toBeGreaterThanOrEqual(4);
});

test('keeps approval navigation inside the card without sending Tab or text to the terminal', async ({
  page,
}) => {
  await page.goto('/?sessions=1&mcpEnabled=true');
  const terminal = page.getByRole('textbox', { name: 'Terminal input' });
  await expect(terminal).toBeFocused();
  const writes = await page.evaluateHandle(() => {
    const events: string[] = [];
    window.__synapseMockTerminalWrite = (_id, data) => events.push(data);
    window.__synapseMockMcpApproval?.('sample');
    return events;
  });
  const card = page.getByRole('dialog', { name: 'MCP 审批' });
  const first = card.getByRole('button', { name: '允许一次', exact: true });
  const last = card.getByRole('button', { name: '拒绝' });
  await expect(card.locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Shift+Tab');
  await expect(last).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(card.locator(':focus')).toHaveCount(1);

  // Before the fix this sequence moved focus to xterm, which wrote the second Tab.
  await first.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('x');
  expect(await writes.jsonValue()).toEqual([]);
  await expect(first).toBeFocused();
  await expect(card).toBeVisible();
  await last.click();
  await expect(card).toHaveCount(0);
  await expect(terminal).toBeFocused();

  await page.evaluate(() => window.__synapseMockMcpApproval?.('sample\n'.repeat(40)));
  const command = card.locator('pre[aria-label="命令全文"]');
  await expect(card.getByText('可滚动查看')).toBeVisible();
  await page.keyboard.press('Tab');
  // Chromium may also make the card body itself tabbable when it scrolls.
  if (!(await command.evaluate((element) => element.matches(':focus')))) {
    await page.keyboard.press('Tab');
  }
  await expect(command).toBeFocused();
  await page.keyboard.press('PageDown');
  await expect.poll(() => command.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await page.keyboard.press('Shift+Tab');
  await expect(card.locator(':focus')).toHaveCount(1);
  expect(await writes.jsonValue()).toEqual([]);
  await last.click();
  await expect(terminal).toBeFocused();
  await page.keyboard.press('x');
  expect(await writes.jsonValue()).toEqual(['x']);
});

test('keeps command search and empty results readable on a custom background', async ({ page }) => {
  await page.goto('/?sessions=1');
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByTestId('settings-workspace').getByRole('button', { name: /外观/ }).click();
  const theme = page.getByTestId('theme-settings-section');
  await theme.getByRole('radio', { name: '浅色' }).check();
  await theme.getByLabel('启用自定义配色').check();
  await theme.getByLabel('背景色 输入').fill('#000000');
  await theme.getByLabel('前景色 输入').fill('#ffffff');
  await theme.getByLabel('强调色 输入').fill('#777777');
  await expect(theme.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: '返回工作区' }).click();

  await page.keyboard.press('Control+Shift+P');
  const search = page.getByRole('combobox', { name: '搜索命令' });
  await search.fill('没有这样的命令');
  await expect(search).toHaveCSS('color', 'rgb(255, 255, 255)');
  expect.soft((await readControl(search)).text).toBeGreaterThanOrEqual(4.5);
  const empty = page.getByText('没有匹配的命令', { exact: true });
  expect.soft((await readControl(empty)).text).toBeGreaterThanOrEqual(4.5);
});

for (const mode of ['light', 'dark'] as const) {
  test(`keeps command selection and disabled reasons readable in ${mode}`, async ({ page }) => {
    await openWorkspace(page, mode, '', 1);
    await page.setViewportSize({ width: 360, height: 600 });
    await page.keyboard.press('Control+Shift+P');
    const palette = page.getByRole('dialog', { name: '命令面板' });
    const search = palette.getByRole('combobox');
    const selected = palette.getByRole('option', { selected: true });
    const hint = palette.getByText('Enter 执行');
    await search.press('ArrowUp');
    await expect(selected).toContainText('重置字号');
    await expect(selected).toBeInViewport({ ratio: 1 });
    expect.soft((await readControl(selected)).ring).toBeGreaterThanOrEqual(3);
    await search.press('ArrowDown');
    await expect(selected).toContainText('新建会话');
    await expect(selected).toBeInViewport({ ratio: 1 });
    expect.soft((await readControl(hint)).text).toBeGreaterThanOrEqual(4.5);

    await search.fill('没有这样的命令');
    await expect(selected).toHaveCount(0);
    await expect(hint).toBeHidden();
    await search.press('Enter');
    await expect(search).toBeFocused();

    await search.fill('切换');
    await expect(selected).toContainText('下一个会话');
    const previous = palette.getByRole('option', { name: /上一个会话/ });
    await expect(previous).toBeDisabled();
    for (const previousSelected of [false, true]) {
      if (previousSelected) await search.press('ArrowDown');
      await expect(previous).toHaveAttribute('aria-selected', String(previousSelected));
      await expect(previous).toHaveCSS('opacity', '1');
      for (const text of ['上一个会话', '没有其他可切换的会话', 'Ctrl+Shift+Tab']) {
        const part = previous.getByText(text, { exact: true });
        await expect(part).toBeInViewport({ ratio: 1 });
        expect.soft((await readControl(part)).text).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect.soft((await readControl(previous)).ring).toBeGreaterThanOrEqual(3);
    await expect(hint).toBeHidden();
    await search.press('Enter');
    await expect(search).toBeFocused();
    await palette.getByRole('option', { name: /全部会话/ }).hover();
    await expect(selected).toContainText('全部会话');
    await expect(search).toHaveAttribute(
      'aria-activedescendant',
      await selected.evaluate((el) => el.id),
    );
    await expect(hint).toBeVisible();
    await search.press('Enter');
    await expect(page.getByRole('combobox', { name: '搜索会话' })).toBeFocused();
  });

  test(`distinguishes expanded, pressed and disabled toolbar controls in ${mode}`, async ({
    page,
  }) => {
    await openWorkspace(page, mode);
    const all = page.getByRole('button', { name: '全部会话', exact: true });
    await all.hover();
    const hover = await readControl(all);
    await page.mouse.down();
    const pressed = await readControl(all);
    await page.mouse.up();
    await expect(all).toHaveAttribute('aria-expanded', 'true');
    await page.mouse.move(0, 0);
    const expanded = await readControl(all);
    expect(new Set([hover.fill, pressed.fill, expanded.fill]).size).toBe(3);
    for (const state of [hover, pressed, expanded]) {
      expect(state.text).toBeGreaterThanOrEqual(4.5);
    }
    await page.keyboard.press('Escape');
    await page.getByRole('tab').first().click({ button: 'right' });
    const disabled = page.getByRole('menuitem', { name: '关闭左侧所有' });
    await expect(disabled).toBeDisabled();
    await page.mouse.move(0, 0);
    const before = await readControl(disabled);
    await disabled.hover();
    expect(await readControl(disabled)).toEqual(before);
  });

  test(`keeps rename actions readable in ${mode}`, async ({ page }) => {
    await openWorkspace(page, mode);
    await page.getByRole('tab').first().press('F2');
    const dialog = page.getByRole('dialog', { name: '重命名会话' });
    const save = dialog.getByRole('button', { name: '保存', exact: true });
    await expectActionStates(page, save);
    await expectActionStates(page, dialog.getByRole('button', { name: '取消' }));
    await dialog.getByRole('textbox').fill(' ');
    await expect(save).toBeDisabled();
    const disabled = await readControl(save);
    await save.hover();
    expect(await readControl(save)).toEqual(disabled);
  });

  test(`keeps split failure feedback readable in ${mode}`, async ({ page }) => {
    await openWorkspace(page, mode, '&shells=none');
    await page.getByRole('button', { name: '向右拆分窗格' }).click();
    const error = page.getByRole('alertdialog', { name: '运行错误' });
    await expect(error).toBeVisible();
    expect
      .soft((await readControl(error.getByText('操作未完成'))).text)
      .toBeGreaterThanOrEqual(4.5);
    await expectActionStates(page, error.getByRole('button', { name: '知道了' }));
  });

  test(`keeps all approval decisions readable in ${mode}`, async ({ page }) => {
    await openWorkspace(page, mode, '&mcpEnabled=true');
    await page.evaluate(() => window.__synapseMockMcpApproval?.('sample'));
    const card = page.getByRole('dialog', { name: 'MCP 审批' });
    await expect(card.getByRole('button')).toHaveCount(3);
    for (const name of ['允许一次', '本会话内放行该命令', '拒绝']) {
      await expectActionStates(page, card.getByRole('button', { name, exact: true }));
    }
  });

  for (const [phase, label] of [
    ['available', '下载更新'],
    ['ready', '重启并更新'],
  ] as const) {
    test(`shows keyboard focus on ${label} in ${mode}`, async ({ page }) => {
      await openWorkspace(page, mode, `&updates=${phase}`);
      await page.getByRole('button', { name: '设置', exact: true }).click();
      await page
        .getByRole('navigation', { name: '设置分类' })
        .getByRole('button', { name: '通用' })
        .click();
      await expectActionStates(page, page.getByRole('button', { name: label, exact: true }));
    });
  }

  test(`keeps Sharing actions reachable at minimum height in ${mode}`, async ({ page }) => {
    await page.setViewportSize({ width: 420, height: 600 });
    await openWorkspace(page, mode);
    await page.getByRole('button', { name: '当前会话操作' }).click();
    await page.getByRole('menuitem', { name: '共享到 MCP' }).click();
    const dialog = page.getByRole('dialog', { name: '共享终端会话' });
    for (const name of ['复制共享提示词块', '仅复制裸 ID', '取消共享']) {
      const action = dialog.getByRole('button', { name, exact: true });
      await expect(action).toBeInViewport({ ratio: 1 });
      await expectActionStates(page, action);
    }
  });
}
