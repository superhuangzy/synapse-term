import { expect, test, type Locator, type Page } from '@playwright/test';

interface RgbColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

interface ConfirmDialogColors {
  panelBackground: RgbColor;
  headerBackground: RgbColor;
  footerBackground: RgbColor;
  titleColor: RgbColor;
  bodyColor: RgbColor;
  cancelColor: RgbColor;
  confirmBackground: RgbColor;
  confirmColor: RgbColor;
}

function parseCssColor(value: string): RgbColor {
  const rgbMatch = value.match(
    /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)$/i,
  );
  if (rgbMatch !== null) {
    return {
      r: Number.parseFloat(rgbMatch[1]),
      g: Number.parseFloat(rgbMatch[2]),
      b: Number.parseFloat(rgbMatch[3]),
      a: rgbMatch[4] === undefined ? 1 : Number.parseFloat(rgbMatch[4]),
    };
  }
  const srgbMatch = value.match(
    /^color\(\s*srgb\s+([-\d.]+%?)\s+([-\d.]+%?)\s+([-\d.]+%?)(?:\s*\/\s*([-\d.]+%?))?\s*\)$/i,
  );
  if (srgbMatch !== null) {
    const channel = (part: string): number => {
      const parsed = Number.parseFloat(part);
      return part.endsWith('%') ? (parsed / 100) * 255 : parsed * 255;
    };
    return {
      r: channel(srgbMatch[1]),
      g: channel(srgbMatch[2]),
      b: channel(srgbMatch[3]),
      a: srgbMatch[4] === undefined ? 1 : Number.parseFloat(srgbMatch[4]),
    };
  }
  const oklabMatch = value.match(
    /^oklab\(\s*([-\d.]+%?)\s+([-\d.]+%?)\s+([-\d.]+%?)(?:\s*\/\s*([-\d.]+%?))?\s*\)$/i,
  );
  if (oklabMatch !== null) {
    const lightness = Number.parseFloat(oklabMatch[1]);
    const oklabA = Number.parseFloat(oklabMatch[2]);
    const oklabB = Number.parseFloat(oklabMatch[3]);
    const lPrime = lightness + 0.3963377774 * oklabA + 0.2158037573 * oklabB;
    const mPrime = lightness - 0.1055613458 * oklabA - 0.0638541728 * oklabB;
    const sPrime = lightness - 0.0894841775 * oklabA - 1.291485548 * oklabB;
    const l = lPrime ** 3;
    const m = mPrime ** 3;
    const s = sPrime ** 3;
    const clamp = (channel: number): number => Math.min(1, Math.max(0, channel));
    return {
      r: clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) * 255,
      g: clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) * 255,
      b: clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s) * 255,
      a: oklabMatch[4] === undefined ? 1 : Number.parseFloat(oklabMatch[4]),
    };
  }
  throw new Error(`Unsupported computed color: ${value}`);
}

function compositeOverBackground(foreground: RgbColor, background: RgbColor): RgbColor {
  if (foreground.a >= 1) return foreground;
  return {
    r: foreground.r * foreground.a + background.r * (1 - foreground.a),
    g: foreground.g * foreground.a + background.g * (1 - foreground.a),
    b: foreground.b * foreground.a + background.b * (1 - foreground.a),
    a: 1,
  };
}

function contrastRatio(first: RgbColor, second: RgbColor): number {
  const firstComposite = compositeOverBackground(first, second);
  const luminance = (color: RgbColor): number => {
    const linearize = (channel: number): number => {
      const normalized = channel / 255;
      return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
    };
    return linearize(color.r) * 0.2126 + linearize(color.g) * 0.7152 + linearize(color.b) * 0.0722;
  };
  const firstLuminance = luminance(firstComposite);
  const secondLuminance = luminance(second);
  const lighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

async function openCloseConfirmation(page: Page): Promise<Locator> {
  await page.getByRole('tab').first().click({ button: 'right' });
  const menu = page.getByRole('menu', { name: '会话操作菜单' });
  await menu.getByRole('menuitem', { name: '关闭当前' }).click();
  const confirmation = page.getByRole('alertdialog', { name: '操作确认' });
  await expect(confirmation).toBeVisible();
  return confirmation;
}

async function setThemeMode(page: Page, mode: 'light' | 'dark'): Promise<void> {
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page
    .getByRole('navigation', { name: '设置分类' })
    .getByRole('button', { name: /外观/ })
    .click();
  await page.getByLabel(mode === 'light' ? '浅色' : '深色').check();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe(mode);
  await page.getByRole('button', { name: '返回工作区' }).click();
}

async function readConfirmDialogColors(confirmation: Locator): Promise<ConfirmDialogColors> {
  const colors = await confirmation.evaluate((root) => {
    const panel = root.firstElementChild;
    const header = panel?.firstElementChild;
    const body = panel?.children[1];
    const footer = panel?.children[2];
    const heading = header?.querySelector('h2');
    const cancel = footer
      ? Array.from(footer.querySelectorAll('button')).find((button) =>
          button.textContent?.includes('取消'),
        )
      : undefined;
    const confirm = footer
      ? Array.from(footer.querySelectorAll('button')).find(
          (button) => !button.textContent?.includes('取消'),
        )
      : undefined;
    const readColor = (element: Element | undefined | null, property: string): string =>
      element === undefined || element === null
        ? ''
        : getComputedStyle(element)[property as keyof CSSStyleDeclaration].toString();
    return {
      panelBackground: readColor(panel, 'backgroundColor'),
      headerBackground: readColor(header, 'backgroundColor'),
      footerBackground: readColor(footer, 'backgroundColor'),
      titleColor: readColor(heading, 'color'),
      bodyColor: readColor(body, 'color'),
      cancelColor: readColor(cancel, 'color'),
      confirmBackground: readColor(confirm, 'backgroundColor'),
      confirmColor: readColor(confirm, 'color'),
    };
  });
  const parse = (value: string): RgbColor => parseCssColor(value);
  return {
    panelBackground: parse(colors.panelBackground),
    headerBackground: parse(colors.headerBackground),
    footerBackground: parse(colors.footerBackground),
    titleColor: parse(colors.titleColor),
    bodyColor: parse(colors.bodyColor),
    cancelColor: parse(colors.cancelColor),
    confirmBackground: parse(colors.confirmBackground),
    confirmColor: parse(colors.confirmColor),
  };
}

function expectReadable(colors: ConfirmDialogColors): void {
  expect(contrastRatio(colors.titleColor, colors.headerBackground)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(colors.bodyColor, colors.panelBackground)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(colors.cancelColor, colors.footerBackground)).toBeGreaterThanOrEqual(4.5);
  expect(colors.confirmBackground.a).toBeGreaterThan(0);
  expect(contrastRatio(colors.confirmColor, colors.confirmBackground)).toBeGreaterThanOrEqual(4.5);
}

test('keeps the close confirmation readable in dark and light themes', async ({ page }) => {
  await page.goto('/?sessions=2');
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');

  const darkConfirmation = await openCloseConfirmation(page);
  expectReadable(await readConfirmDialogColors(darkConfirmation));
  await darkConfirmation.getByRole('button', { name: '取消', exact: true }).click();
  await expect(darkConfirmation).toHaveCount(0);

  await setThemeMode(page, 'light');
  const lightConfirmation = await openCloseConfirmation(page);
  expectReadable(await readConfirmDialogColors(lightConfirmation));
});

test('keeps up to twenty Sessions reachable through tabs and search', async ({ page }) => {
  await page.setViewportSize({ width: 980, height: 640 });
  await page.goto('/?sessions=20&stale=2');

  const tabs = page.getByRole('tablist', { name: '终端会话' });
  await expect(tabs).toBeVisible();
  await expect(tabs.getByRole('tab')).toHaveCount(20);
  await expect(page.getByRole('button', { name: '新建终端会话' })).toBeVisible();

  await page.getByRole('button', { name: '全部会话' }).click();
  const allSessions = page.getByRole('dialog', { name: '全部会话' });
  await expect(allSessions).toBeVisible();
  const allSessionsBox = await allSessions.boundingBox();
  expect(allSessionsBox).not.toBeNull();
  expect(allSessionsBox!.y).toBeGreaterThan(40);
  expect(allSessionsBox!.y).toBeLessThan(220);
  await expect(allSessions.getByRole('option')).toHaveCount(20);
  await allSessions.getByPlaceholder('搜索会话').fill('session 20');
  await expect(allSessions.getByRole('option', { name: /session 20.*Git Bash/i })).toBeVisible();
  await allSessions.getByRole('option', { name: /session 20.*Git Bash/i }).click();
  await expect(page.getByLabel('session 20 终端')).toBeVisible();

  await page.getByRole('button', { name: '全部会话' }).click();
  const openSessions = page.getByRole('dialog', { name: '全部会话' });
  await openSessions.getByRole('button', { exact: true, name: '关闭 session 20' }).click();
  const closeConfirm = page.getByRole('alertdialog', { name: '操作确认' });
  await expect(closeConfirm).toBeVisible();
  await closeConfirm.getByRole('button', { name: '关闭终端', exact: true }).click();
  await expect(page.getByRole('tab', { name: /session 20/i })).toHaveCount(0);
});

test('uses default aliases and supports duplicate renames', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?sessions=2');

  await page.getByRole('button', { name: '新建终端会话', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '新建终端会话' });
  const alias = dialog.getByLabel('Session Alias');
  await expect(alias).toHaveValue('终端 1');
  await alias.fill('   ');
  await dialog.getByRole('button', { name: '创建会话', exact: true }).click();

  const createdTab = page.getByRole('tab', { name: '终端 1 Zsh', exact: true });
  await expect(createdTab).toBeVisible();
  await createdTab.click({ button: 'right' });
  const contextMenu = page.getByRole('menu', { name: '会话操作菜单' });
  await expect(contextMenu).toBeVisible();
  await contextMenu.getByRole('menuitem', { name: '重命名' }).click();
  const renameDialog = page.getByRole('dialog', { name: '重命名会话' });
  await expect(renameDialog).toBeVisible();
  await renameDialog.getByLabel('名称').fill('session 1');
  await renameDialog.getByRole('button', { name: '保存', exact: true }).click();
  const original = page.getByRole('tab', {
    name: 'session 1（ID 后缀 on-1） Git Bash',
    exact: true,
  });
  const renamed = page.getByRole('tab', { name: 'session 1（ID 后缀 on-3） Zsh', exact: true });
  await expect(original.getByText('…on-1')).toBeVisible();
  await expect(renamed.getByText('…on-3')).toBeVisible();
  await expect(page.getByRole('button', { name: '关闭 session 1（ID 后缀 on-3）' })).toBeVisible();
});

test('窄窗单项分层显示长名称和终端类型，关闭与键盘焦点可见', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 600 });
  await page.goto('/?sessions=1');
  const tab = page.getByRole('tab');
  await tab.dblclick();
  const rename = page.getByRole('dialog', { name: '重命名会话' });
  const title = '客户端日志排查与打包联调 · release';
  await rename.getByLabel('名称').fill(title);
  await rename.getByRole('button', { name: '保存', exact: true }).click();
  await expect(tab).toHaveAccessibleName(`${title} Git Bash`);
  await expect(tab).toHaveAttribute('title', `${title} · Git Bash · 终端运行中`);
  const type = tab.getByText('Git Bash', { exact: true });
  await expect(type).toBeInViewport({ ratio: 1 });
  const nameBox = await tab.getByText(title, { exact: true }).boundingBox();
  const typeBox = await type.boundingBox();
  expect(typeBox!.y).toBeGreaterThanOrEqual(nameBox!.y + nameBox!.height);
  expect(await type.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await expect(page.getByRole('button', { name: /滚动会话标签/ })).toHaveCount(0);
  await tab.press('Home');
  await expect(tab).toBeFocused();
  const close = page.getByRole('button', { name: `关闭 ${title}`, exact: true });
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await expect(close).toBeInViewport({ ratio: 1 });
  await expect(close).toHaveCSS('opacity', '1');
});

test('窄窗同名标签同时保留终端类型、新输出、共享和外部执行提示', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 600 });
  await page.goto('/?sessions=5');
  const first = page.getByRole('tab').first();
  await first.press('F2');
  const rename = page.getByRole('dialog', { name: '重命名会话' });
  await rename.getByLabel('名称').fill('session 2');
  await rename.getByRole('button', { name: '保存', exact: true }).click();
  await first.press('Shift+F10');
  await page.getByRole('menuitem', { name: '共享到 MCP', exact: true }).click();
  await page.getByRole('dialog', { name: '共享终端会话' }).getByLabel('关闭共享').click();
  await first.press('ArrowRight');
  await page.evaluate(() => {
    window.__synapseMockTerminalOutput?.('session-1', '后台输出');
    window.__synapseMockMcpApproval?.('build');
  });
  await page
    .getByRole('dialog', { name: 'MCP 审批' })
    .getByRole('button', { name: '允许一次' })
    .click();
  await page.getByRole('button', { name: '向左滚动会话标签' }).click();
  await expect(first).toBeInViewport({ ratio: 1 });
  await expect(first).toHaveAccessibleDescription('终端运行中，有新输出，已共享到 MCP，外部执行中');
  for (const label of ['终端运行中', '有新输出', '已共享到 MCP', '外部执行中']) {
    await expect(first.getByLabel(label, { exact: true })).toBeInViewport({ ratio: 1 });
  }
  for (const text of ['Git Bash', '…on-1']) {
    const part = first.getByText(text, { exact: true });
    await expect(part).toBeInViewport({ ratio: 1 });
    expect(await part.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  }
  await expect(page.getByRole('tab', { selected: true })).toHaveAccessibleName(
    'session 2（ID 后缀 on-2） Git Bash',
  );
  await first.click();
  await expect(first).toHaveAccessibleDescription('终端运行中，已共享到 MCP，外部执行中');
  await page.evaluate(() => window.__synapseMockMcpFinish?.());
  await expect(first).toHaveAccessibleDescription('终端运行中，已共享到 MCP');
});

async function visibleTabs(list: Locator) {
  return list.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const visible: number[] = [];
    const partial: number[] = [];
    element.querySelectorAll('[role="tab"]').forEach((tab, index) => {
      const { left, right } = tab.getBoundingClientRect();
      if (right <= bounds.left || left >= bounds.right) return;
      if (left < bounds.left - 1 || right > bounds.right + 1) partial.push(index + 1);
      else visible.push(index + 1);
    });
    return { visible, partial };
  });
}

test('五项从窄窗和大窗调整至同一桌面宽度，均能完整显示且无需箭头', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 600 });
  await page.goto('/?sessions=5');
  const list = page.getByRole('tablist');
  const arrows = page.getByRole('button', { name: /滚动会话标签/ });
  await expect(arrows).toHaveCount(2);
  for (const width of [1500, 1700, 1500, 1280]) {
    await page.setViewportSize({ width, height: 720 });
    await expect(arrows).toHaveCount(0);
    await expect.poll(() => visibleTabs(list)).toEqual({ visible: [1, 2, 3, 4, 5], partial: [] });
    await expect(page.getByRole('button', { name: '关闭 session 5' })).toBeInViewport({ ratio: 1 });
  }
});

test('浅深与低对比度自定义配色下，活动、悬停和键盘聚焦各自可辨', async ({ page }) => {
  await page.goto('/?sessions=5');
  const tabs = page.getByRole('tab');
  for (const mode of ['dark', 'light', 'custom'] as const) {
    if (mode === 'custom') {
      await page.getByRole('button', { name: '设置', exact: true }).click();
      await page.getByLabel('启用自定义配色').check();
      for (const label of ['前景色', '强调色', '背景色']) {
        await page.getByLabel(`${label} 输入`).fill('#777777');
      }
      await page.getByRole('button', { name: '返回工作区' }).click();
    } else {
      await setThemeMode(page, mode);
    }
    await tabs.first().press('ArrowRight');
    await tabs.nth(2).hover();
    const [active, hovered] = await tabs.evaluateAll((nodes) =>
      nodes.slice(1, 3).map((tab) => {
        const style = getComputedStyle(tab);
        return {
          color: getComputedStyle(tab.parentElement!).backgroundColor,
          title: getComputedStyle(tab.querySelector('.session-tab-title')!).color,
          type: getComputedStyle(tab.querySelector('.session-tab-type')!).color,
          focus: style.outlineColor,
          outline: style.outlineStyle,
        };
      }),
    );
    if (!active || !hovered) throw new Error('缺少选中或悬停标签');
    expect(active.color).not.toBe(hovered.color);
    expect(active.outline).not.toBe('none');
    expect(hovered.outline).toBe('none');
    const background = parseCssColor(active.color);
    expect(contrastRatio(parseCssColor(active.focus), background)).toBeGreaterThanOrEqual(3);
    for (const item of [active, hovered]) {
      const surface = parseCssColor(item.color);
      expect(surface.a).toBe(1);
      for (const text of [item.title, item.type]) {
        expect(contrastRatio(parseCssColor(text), surface), mode).toBeGreaterThanOrEqual(4.5);
      }
    }
  }
});

function observeTerminalWrites(page: Page) {
  return page.evaluateHandle(() => {
    const received: { id: string; data: string }[] = [];
    window.__synapseMockTerminalWrite = (id, data) => received.push({ id, data });
    return received;
  });
}

for (const { role, name } of [
  { role: 'dialog', name: '全部会话' },
  { role: 'menu', name: '会话操作菜单' },
] as const) {
  test(`打开${name}后直接切标签，查找按键与查询词不写入终端`, async ({ page }) => {
    await page.goto('/?sessions=3');
    const tabs = page.getByRole('tab');
    const writes = await observeTerminalWrites(page);
    if (role === 'dialog') await page.getByRole('button', { name }).click();
    else await tabs.last().click({ button: 'right' });
    const overlay = page.getByRole(role, { name });
    await expect(overlay).toBeVisible();

    await tabs.nth(1).click();
    await page.keyboard.press('Control+f');
    await page.keyboard.type('find');
    expect(await writes.jsonValue()).toEqual([]);
    await expect(overlay).toHaveCount(0);
    await expect(page.getByLabel('搜索终端输出')).toHaveValue('find');
    await page.keyboard.press('Escape');
    await expect(
      page.locator('[data-session-id="session-2"] .xterm-helper-textarea'),
    ).toBeFocused();
    await page.keyboard.press('x');
    expect(await writes.jsonValue()).toEqual([{ id: 'session-2', data: 'x' }]);
  });
}

test('手动横滚后键盘仍显露完整目标，换行键只发给当前终端', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?sessions=20');
  const list = page.getByRole('tablist');
  const tabs = list.getByRole('tab');
  await expect(tabs.first()).toBeInViewport({ ratio: 1 });
  const writes = await observeTerminalWrites(page);
  await tabs.first().focus();
  await list.hover();
  await page.mouse.wheel(530, 0);
  await expect(tabs.first()).not.toBeInViewport();
  await page.keyboard.press('Home');
  await expect(tabs.first()).toBeInViewport({ ratio: 1 });
  await expect(tabs.first()).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(tabs.last()).toBeFocused();
  await expect(tabs.last()).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: '向右滚动会话标签' })).toBeDisabled();
  await page.setViewportSize({ width: 360, height: 600 });
  await expect(page.getByRole('button', { name: '关闭 session 20' })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('ArrowRight');
  await expect(tabs.first()).toBeFocused();
  await expect(page.getByRole('button', { name: '向左滚动会话标签' })).toBeDisabled();
  await page.keyboard.press('End');
  await expect(tabs.last()).toBeFocused();
  await expect(page.getByRole('button', { name: '关闭 session 20' })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-session-id="session-20"] .xterm-helper-textarea')).toBeFocused();
  expect(await writes.jsonValue()).toEqual([]);
  await page.keyboard.press('Enter');
  await expect.poll(() => writes.jsonValue()).toEqual([{ id: 'session-20', data: '\r' }]);
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 420, height: 640 },
  { width: 360, height: 600 },
]) {
  test(`${viewport.width}px 逐页浏览二十项，保留当前 Session、新输出和固定工具`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(viewport);
    await page.goto('/?sessions=20');
    const list = page.getByRole('tablist');
    const left = page.getByRole('button', { name: '向左滚动会话标签' });
    const right = page.getByRole('button', { name: '向右滚动会话标签' });
    const all = page.getByRole('button', { name: '全部会话', exact: true });
    await expect(left).toBeDisabled();
    await expect(right).toBeEnabled();
    const tools = await all.boundingBox();
    const writes = await page.evaluateHandle(() => {
      const received: string[] = [];
      window.__synapseMockTerminalWrite = (id, data) => received.push(`${id} ${data}`);
      window.__synapseMockTerminalOutput?.('session-20', '后台输出');
      return received;
    });
    const first = await visibleTabs(list);
    const size = first.visible.length;
    expect(size).toBeGreaterThanOrEqual(viewport.width >= 1280 ? 5 : 1);
    expect(first.partial).toEqual([]);
    for (let start = size; start < 20; start += size) {
      await right.click();
      const visible = Array.from(
        { length: size },
        (_, offset) => Math.min(start, 20 - size) + offset + 1,
      );
      await expect.poll(() => visibleTabs(list)).toEqual({ visible, partial: [] });
    }
    await expect(right).toBeDisabled();
    await expect(list.getByRole('tab').last().getByLabel('有新输出')).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: '关闭 session 20' })).toBeInViewport({
      ratio: 1,
    });
    expect(await all.boundingBox()).toEqual(tools);
    await left.click();
    await expect(right).toBeEnabled();
    expect((await visibleTabs(list)).partial).toEqual([]);
    await expect(page.getByRole('tab', { selected: true })).toHaveAccessibleName(
      'session 1 Git Bash',
    );
    await expect(all).toHaveAccessibleDescription(/1 个会话有新输出/);
    expect(await writes.jsonValue()).toEqual([]);
  });
}

test('closes the all-sessions popover when clicking outside', async ({ page }) => {
  await page.goto('/?sessions=2');
  await page.getByRole('button', { name: '全部会话' }).click();
  const allSessions = page.getByRole('dialog', { name: '全部会话' });
  await expect(allSessions).toBeVisible();

  await page.mouse.click(320, 600);
  await expect(allSessions).toHaveCount(0);
});

test('closes all terminals from the all-sessions popover', async ({ page }) => {
  await page.goto('/?sessions=3');
  await expect(page.getByRole('tab')).toHaveCount(3);

  await page.getByRole('button', { name: '全部会话' }).click();
  const popover = page.getByRole('dialog', { name: '全部会话' });
  await popover.getByRole('button', { name: '关闭全部终端' }).click();
  const confirm = page.getByRole('alertdialog', { name: '操作确认' });
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: '全部关闭', exact: true }).click();

  await expect(page.getByRole('tab')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '快速新建终端会话' })).toBeVisible();
});

test('closes the current tab from the context menu', async ({ page }) => {
  await page.goto('/?sessions=3');
  await page
    .getByRole('tab', { name: 'session 2 Git Bash', exact: true })
    .click({ button: 'right' });
  const menu = page.getByRole('menu', { name: '会话操作菜单' });
  await menu.getByRole('menuitem', { name: '关闭当前' }).click();
  const confirm = page.getByRole('alertdialog', { name: '操作确认' });
  await confirm.getByRole('button', { name: '关闭终端', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'session 2 Git Bash', exact: true })).toHaveCount(0);
  await expect(page.getByRole('tab')).toHaveCount(2);
});

test('closes left and right tabs from the context menu', async ({ page }) => {
  await page.goto('/?sessions=4');
  await page
    .getByRole('tab', { name: 'session 3 Git Bash', exact: true })
    .click({ button: 'right' });
  let menu = page.getByRole('menu', { name: '会话操作菜单' });
  await menu.getByRole('menuitem', { name: '关闭左侧所有' }).click();
  let confirm = page.getByRole('alertdialog', { name: '操作确认' });
  await confirm.getByRole('button', { name: '关闭所选', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'session 1 Git Bash', exact: true })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'session 3 Git Bash', exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'session 4 Git Bash', exact: true })).toBeVisible();

  await page
    .getByRole('tab', { name: 'session 3 Git Bash', exact: true })
    .click({ button: 'right' });
  menu = page.getByRole('menu', { name: '会话操作菜单' });
  await menu.getByRole('menuitem', { name: '关闭右侧所有' }).click();
  confirm = page.getByRole('alertdialog', { name: '操作确认' });
  await confirm.getByRole('button', { name: '关闭所选', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'session 4 Git Bash', exact: true })).toHaveCount(0);
  await expect(page.getByRole('tab')).toHaveCount(1);
});

test('closes all tabs from the context menu', async ({ page }) => {
  await page.goto('/?sessions=3');
  await page
    .getByRole('tab', { name: 'session 1 Git Bash', exact: true })
    .click({ button: 'right' });
  const menu = page.getByRole('menu', { name: '会话操作菜单' });
  await menu.getByRole('menuitem', { name: '关闭所有' }).click();
  const confirm = page.getByRole('alertdialog', { name: '操作确认' });
  await confirm.getByRole('button', { name: '全部关闭', exact: true }).click();
  await expect(page.getByRole('tab')).toHaveCount(0);
});

test('reveals the selected tab after switching from the list and resizing', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?sessions=20');
  await page.getByRole('button', { name: '全部会话', exact: true }).click();
  await page.getByRole('option', { name: 'session 20 Git Bash', exact: true }).click();
  const selected = page.getByRole('tab', { name: 'session 20 Git Bash', exact: true });
  await expect(selected).toHaveAttribute('aria-selected', 'true');
  await expect(selected).toBeInViewport({ ratio: 1 });
  const closeSelected = page.getByRole('button', { name: '关闭 session 20', exact: true });
  await expect(closeSelected).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 760, height: 720 });
  await expect(selected).toBeInViewport({ ratio: 1 });
  await expect(closeSelected).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: '新建终端会话', exact: true })).toBeInViewport();
  await expect(page.getByRole('button', { name: '当前会话操作', exact: true })).toBeInViewport();
  const tabList = page.getByRole('tablist', { name: '终端会话' });
  const scrollLeft = await tabList.evaluate((element) => element.scrollLeft);
  await page.getByRole('button', { name: '向左滚动会话标签' }).click();
  await expect
    .poll(() => tabList.evaluate((element) => element.scrollLeft))
    .toBeLessThan(scrollLeft);
});

test('navigates tabs with the keyboard and opens the visible session menu', async ({ page }) => {
  await page.goto('/?sessions=3');
  const first = page.getByRole('tab', { name: 'session 1 Git Bash', exact: true });
  const second = page.getByRole('tab', { name: 'session 2 Git Bash', exact: true });
  const last = page.getByRole('tab', { name: 'session 3 Git Bash', exact: true });
  await first.focus();
  await first.press('ArrowRight');
  await expect(second).toBeFocused();
  await expect(second).toHaveAttribute('aria-selected', 'true');
  await second.press('End');
  await expect(last).toBeFocused();
  await last.press('ArrowRight');
  await expect(first).toBeFocused();
  await expect(second).toHaveAttribute('tabindex', '-1');

  await page.getByRole('button', { name: '当前会话操作', exact: true }).click();
  const menu = page.getByRole('menu', { name: '会话操作菜单' });
  await expect(menu).toBeInViewport({ ratio: 1 });
  const rename = menu.getByRole('menuitem', { name: '重命名', exact: true });
  await expect(rename).toBeFocused();
  await rename.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: '共享到 MCP' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).not.toBeVisible();
  await expect(first).toBeFocused();
  await first.press('F2');
  await expect(page.getByRole('dialog', { name: '重命名会话' })).toBeVisible();
});
