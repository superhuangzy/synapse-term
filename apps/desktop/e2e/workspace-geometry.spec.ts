import { expect, test, type Locator, type Page } from '@playwright/test';

const LONG_EXTERNAL_COMMAND =
  'npm run deploy -- --environment production --region ap-southeast-1 --confirm --verbose '.repeat(
    8,
  );

async function openLightWorkspace(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?sessions=5&mcpEnabled=true');
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByLabel('浅色', { exact: true }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: '返回工作区' }).click();
  await expect(page.getByRole('tab')).toHaveCount(5);
}

async function expectCenterHit(control: Locator): Promise<void> {
  await expect(control).toBeInViewport({ ratio: 1 });
  await expect
    .poll(() =>
      control.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const hit = document.elementFromPoint(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
        );
        return element.contains(hit);
      }),
    )
    .toBe(true);
}

async function observeTerminalResizes(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const pageWindow = window as Window & {
      __synapseMockTerminalResizeEvents?: [string, number, number][];
    };
    const events: [string, number, number][] = [];
    pageWindow.__synapseMockTerminalResizeEvents = events;
    pageWindow.__synapseMockTerminalResize = (sessionId, columns, rows) => {
      events.push([sessionId, columns, rows]);
    };
  });
}

async function terminalResizeEvents(page: Page): Promise<[string, number, number][]> {
  return page.evaluate(() => {
    const pageWindow = window as Window & {
      __synapseMockTerminalResizeEvents?: [string, number, number][];
    };
    return pageWindow.__synapseMockTerminalResizeEvents ?? [];
  });
}

async function paneResizeEvents(page: Page, pane: Locator): Promise<[string, number, number][]> {
  const sessionId = await pane.getAttribute('data-session-id');
  if (sessionId === null) throw new Error('Terminal pane has no Session ID');
  return (await terminalResizeEvents(page)).filter(([id]) => id === sessionId);
}

async function observeWrites(page: Page) {
  return page.evaluateHandle(() => {
    const writes: [string, string][] = [];
    window.__synapseMockTerminalWrite = (id, data) => writes.push([id, data]);
    return writes;
  });
}

async function terminalMetrics(pane: Locator): Promise<{
  contentHeight: number;
  rows: number;
  surfaceHeight: number;
}> {
  return pane.evaluate((element) => {
    const content = element.querySelector<HTMLElement>('.prototype-terminal-content');
    const rows = element.querySelector<HTMLElement>('.xterm-rows');
    const surface = element.querySelector<HTMLElement>('.terminal-surface');
    return {
      contentHeight: Math.round(content?.getBoundingClientRect().height ?? 0),
      rows: rows?.children.length ?? 0,
      surfaceHeight: Math.round(surface?.getBoundingClientRect().height ?? 0),
    };
  });
}

async function finishMockExecution(page: Page): Promise<void> {
  await page.evaluate(() => {
    const finish = (window as Window & { __synapseMockMcpFinish?: () => void })
      .__synapseMockMcpFinish;
    if (finish === undefined) throw new Error('Mock execution finish hook is unavailable');
    finish();
  });
}

async function holdInterrupt(page: Page) {
  return page.evaluateHandle(() => {
    const writes: [string, string][] = [];
    let settle!: () => void;
    let fail!: (error: Error) => void;
    const pending = new Promise<void>((resolve, reject) => {
      settle = resolve;
      fail = reject;
    });
    window.__synapseMockTerminalWrite = (id, data) => {
      writes.push([id, data]);
      if (data === '\x03') return pending;
    };
    return { writes, settle, fail };
  });
}

async function verifyExecutionLayout(
  page: Page,
  pane: Locator,
  commandText: string,
): Promise<void> {
  await settleTerminalLayout(page, pane);
  const before = await terminalMetrics(pane);
  const initialResizes = await paneResizeEvents(page, pane);
  expect(initialResizes.at(-1)?.[2]).toBe(before.rows);
  await page.evaluate((command) => window.__synapseMockMcpApproval?.(command), commandText);
  const approval = page.getByRole('dialog', { name: 'MCP 审批' });
  await approval.getByRole('button', { name: '允许一次', exact: true }).click();
  const banner = pane.getByTestId('external-execution-banner');
  await expect(banner).toBeVisible();
  await expectCenterHit(banner.getByRole('button', { name: '中断外部执行' }));
  await expect(banner.locator('.external-execution-source')).toBeVisible();
  await expect(banner.locator('.external-execution-source')).toContainText('MCP 外部客户端');
  const command = banner.locator('.external-execution-command');
  await expect(command).toHaveAttribute('title', commandText);
  await expect.poll(async () => terminalMetrics(pane)).toEqual(before);
  await expect.poll(async () => paneResizeEvents(page, pane)).toHaveLength(initialResizes.length);
  const interruptWrite = await holdInterrupt(page);
  await command.focus();
  await expect
    .poll(async () => command.evaluate((element) => element.scrollHeight > element.clientHeight))
    .toBe(true);
  await page.keyboard.press('PageDown');
  await expect
    .poll(async () => command.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);
  await expect.poll(async () => terminalMetrics(pane)).toEqual(before);
  await expect.poll(async () => paneResizeEvents(page, pane)).toHaveLength(initialResizes.length);
  await page.keyboard.press('Tab');
  const interrupt = banner.getByRole('button', { name: '中断外部执行' });
  await expect(interrupt).toBeFocused();
  await expect(interrupt).toHaveCSS('outline-width', '2px');
  const sessionId = await pane.getAttribute('data-session-id');
  if (sessionId === null) throw new Error('Terminal pane has no Session ID');
  await page.keyboard.press('Enter');
  await expect(interrupt).toBeDisabled();
  await expect(interrupt).toHaveAttribute('aria-busy', 'true');
  await expect(interrupt).toHaveText('发送中');
  await expectCenterHit(interrupt);
  const buttonBox = await interrupt.boundingBox();
  const tools = await pane.locator('.pane-toolbar').boundingBox();
  if (!buttonBox || !tools) throw new Error('中断按钮或窗格工具栏不可见');
  expect(buttonBox.x + buttonBox.width).toBeLessThanOrEqual(tools.x);
  await page.keyboard.press('Enter');
  expect(await interruptWrite.evaluate(({ writes }) => writes)).toEqual([[sessionId, '\x03']]);
  expect(await terminalMetrics(pane)).toEqual(before);
  await page.keyboard.press('Control+f');
  await expectCenterHit(pane.getByLabel('搜索终端输出'));
  await expectCenterHit(pane.getByRole('button', { name: '关闭搜索' }));
  await page.keyboard.press('Escape');
  await expect(pane.locator('.xterm-helper-textarea')).toBeFocused();
  await interruptWrite.evaluate(({ settle }) => settle());
  await expect(interrupt).toBeEnabled();
  await expect(interrupt).toHaveText('中断');
  await expect(pane.locator('.xterm-helper-textarea')).toBeFocused();
  const retry = await holdInterrupt(page);
  await interrupt.click();
  await expect(interrupt).toBeDisabled();
  await finishMockExecution(page);
  await expect(banner).toHaveCount(0);
  await retry.evaluate(({ fail }) => fail(new Error('终端写入未得到确认。'.repeat(20))));
  const failure = pane.getByRole('alert');
  await expect(failure).toContainText('中断未确认：终端写入未得到确认。');
  await failure.focus();
  await page.keyboard.press('PageDown');
  await expect.poll(() => failure.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await page.keyboard.press('Tab');
  const dismiss = pane.getByRole('button', { name: '关闭中断提示' });
  await expect(dismiss).toBeFocused();
  await expectCenterHit(dismiss);
  expect(await terminalMetrics(pane)).toEqual(before);
  await page.keyboard.press('Enter');
  await expect(failure).toHaveCount(0);
  await expect(pane.locator('.xterm-helper-textarea')).toBeFocused();
  await page.keyboard.press('x');
  expect(await retry.evaluate(({ writes }) => writes)).toEqual([
    [sessionId, '\x03'],
    [sessionId, 'x'],
  ]);
  await expect.poll(async () => terminalMetrics(pane)).toEqual(before);
  await expect.poll(async () => paneResizeEvents(page, pane)).toHaveLength(initialResizes.length);
}

async function settleTerminalLayout(page: Page, pane: Locator): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
  let previous = await terminalMetrics(pane);
  await expect
    .poll(async () => {
      const events = await paneResizeEvents(page, pane);
      const current = await terminalMetrics(pane);
      const stable =
        events.length > 0 &&
        events.at(-1)?.[2] === current.rows &&
        JSON.stringify(current) === JSON.stringify(previous);
      previous = current;
      return stable;
    })
    .toBe(true);
}

test('浅色下中断按钮中心只向当前 Session 写入一次，不拆分窗格', async ({ page }) => {
  await openLightWorkspace(page);
  await page.evaluate(() => window.__synapseMockMcpApproval?.('long-running-task'));
  await page.getByRole('button', { name: '允许一次', exact: true }).click();
  const panes = page.locator('[data-pane-id]');
  await expect(panes).toHaveCount(1);
  const interrupt = page.getByRole('button', { name: '中断外部执行' });
  await expectCenterHit(interrupt);
  const writes = await observeWrites(page);
  const box = await interrupt.boundingBox();
  if (box === null) throw new Error('中断按钮不在视口内');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  expect(await writes.jsonValue()).toEqual([['session-1', '\x03']]);
  await expect(panes).toHaveCount(1);
  await expect(panes).toHaveAttribute('data-session-id', 'session-1');
  await page.setViewportSize({ width: 520, height: 720 });
  await expectCenterHit(interrupt);
});

test('浅色小窗显示完整的全部会话浮层、搜索框和中文名称开头', async ({ page }) => {
  await openLightWorkspace(page);
  const tab = page.getByRole('tab').first();
  await tab.press('F2');
  const dialog = page.getByRole('dialog', { name: '重命名会话' });
  await dialog.getByLabel('名称').fill('研发环境-名称较长的终端会话-只读排查');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.setViewportSize({ width: 420, height: 640 });
  await page.getByRole('button', { name: '全部会话', exact: true }).click();
  const all = page.getByRole('dialog', { name: '全部会话' });
  await expect(all).toBeInViewport({ ratio: 1 });
  await expectCenterHit(all.getByLabel('搜索会话'));
  await expect(all.getByRole('option').first()).toContainText('研发环境');
  await expect(all.locator('.session-all-title').first()).toBeInViewport({ ratio: 1 });
});

test('保留 Windows 标题栏区域，设置和会话按钮可用，已打开的菜单适应缩窗', async ({ page }) => {
  await openLightWorkspace(page);
  // 只覆盖 Mock Renderer 的平台样式，真实原生窗口控件由 Electron 验证。
  await page.locator('.prototype-shell').evaluate((root) => {
    root.setAttribute('data-desktop-platform', 'win32');
  });
  const action = page.getByRole('button', { name: '当前会话操作', exact: true });
  const menu = page.getByRole('menu', { name: '会话操作菜单' });
  await action.click();
  await expect(menu).toBeVisible();
  await page.setViewportSize({ width: 360, height: 600 });
  await expect(menu).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  for (const width of [360, 420]) {
    await page.setViewportSize({ width, height: 600 });
    for (const name of ['新建终端会话', '全部会话', '当前会话操作', '设置']) {
      const button = page.getByRole('button', { name, exact: true });
      await expectCenterHit(button);
      const box = await button.boundingBox();
      if (box === null) throw new Error(`找不到${name}`);
      expect(box.y >= 48 || box.x + box.width <= width - 142).toBe(true);
    }
    await page.getByRole('button', { name: '全部会话', exact: true }).click();
    const all = page.getByRole('dialog', { name: '全部会话' });
    await expect(all).toBeInViewport({ ratio: 1 });
    await expectCenterHit(all.getByLabel('搜索会话'));
    await page.keyboard.press('Escape');
    await expect(all).toHaveCount(0);
  }
});

test('外部执行前后保留终端内容区高度、Surface 高度和行数', async ({ page }) => {
  await observeTerminalResizes(page);
  await page.goto('/?sessions=1&mcpEnabled=true');
  const pane = page.locator('[data-pane-id]').first();
  await expect(pane.locator('.xterm-rows')).toBeVisible();
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 520, height: 640 },
    { width: 360, height: 640 },
  ]) {
    await page.setViewportSize(viewport);
    await verifyExecutionLayout(page, pane, LONG_EXTERNAL_COMMAND);
  }
});

test('终态关闭、查找及窗格工具栏可独立点击', async ({ page }) => {
  await page.goto('/?sessions=1&stale=1');
  const pane = page.locator('[data-pane-id]');
  const close = page
    .getByTestId('session-ended-banner')
    .getByRole('button', { name: '关闭', exact: true });
  await expect(close).toBeVisible();
  await page.keyboard.press('Control+f');
  await page.getByLabel('搜索终端输出').fill('example');
  for (const width of [1280, 520, 420, 360]) {
    await page.setViewportSize({ width, height: 640 });
    await expectCenterHit(close);
    await expectCenterHit(page.getByLabel('搜索终端输出'));
    for (const control of await pane.getByRole('button').all()) {
      if (await control.isEnabled()) await expectCenterHit(control);
    }
  }
  await close.click();
  await expect(page.getByRole('alertdialog', { name: '操作确认' })).toBeVisible();
  await expect(pane).toHaveCount(1);
});

test('缩小窗口后保留嵌套窗格的最小尺寸，键盘聚焦可滚入视野', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?sessions=1');
  const panes = page.locator('[data-pane-id]');
  await expect(page.locator('.xterm-helper-textarea')).toBeFocused();
  await page.keyboard.press('Control+Shift+D');
  await expect(panes).toHaveCount(2);
  await page.keyboard.press('Control+Shift+D');
  await expect(panes).toHaveCount(3);
  await page.setViewportSize({ width: 360, height: 600 });
  const viewport = page.getByRole('tabpanel', { name: '活动终端' });
  await expect
    .poll(() => viewport.evaluate((element) => element.scrollWidth > element.clientWidth))
    .toBe(true);
  await expect(viewport).toHaveCSS('overflow-x', 'auto');
  for (const pane of await panes.all()) {
    const surface = pane.locator('.terminal-surface');
    await expect
      .poll(() => pane.evaluate((element) => element.getBoundingClientRect().width))
      .toBeGreaterThanOrEqual(144);
    await expect
      .poll(() => surface.evaluate((element) => element.clientWidth))
      .toBeGreaterThanOrEqual(80);
    await expect
      .poll(() => surface.evaluate((element) => element.clientHeight))
      .toBeGreaterThanOrEqual(40);
  }
  await expect(panes.last()).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Control+Alt+ArrowLeft');
  await expect(panes.nth(1)).toHaveAttribute('data-focused', 'true');
  await page.keyboard.press('Control+Alt+ArrowLeft');
  await expect(panes.first()).toHaveAttribute('data-focused', 'true');
  await expect(panes.first()).toBeInViewport({ ratio: 1 });
  await expectCenterHit(page.getByRole('button', { name: '向右拆分窗格' }));
  await page.keyboard.press('Control+f');
  const search = page.getByLabel('搜索终端输出');
  await search.fill('example');
  await expectCenterHit(search);
  await expectCenterHit(page.getByRole('button', { name: '关闭搜索' }));
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+Shift+D');
  await expect(page.getByRole('alertdialog')).toContainText('空间不足');
  await expect(panes).toHaveCount(3);
  await expect(page.getByRole('tab')).toHaveCount(3);
});

test('右键和中键切换终端时，所选标签和实际输入属于同一个 Session', async ({ page }) => {
  // Linux xterm uses the primary selection as a middle-click paste. This test isolates
  // pane focus from platform clipboard behavior and asserts the subsequent key input.
  await page.addInitScript(() => {
    document.addEventListener(
      'paste',
      (event) => {
        const target = event.target;
        if (target instanceof HTMLElement && target.classList.contains('xterm-helper-textarea')) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      },
      true,
    );
  });
  await page.goto('/?sessions=1');
  await expect(page.locator('.xterm-helper-textarea')).toBeFocused();
  await page.keyboard.press('Control+Shift+D');
  const panes = page.locator('[data-pane-id]');
  await expect(panes).toHaveCount(2);
  await expect(panes.last().locator('.xterm-helper-textarea')).toBeFocused();
  const writes = await observeWrites(page);
  for (const button of ['right', 'middle'] as const) {
    const index = button === 'right' ? 0 : 1;
    const target = panes.nth(index);
    await target.locator('.xterm-screen').click({ button, position: { x: 50, y: 80 } });
    await expect(target.locator('.xterm-helper-textarea')).toBeFocused();
    await expect(target).toHaveAttribute('data-focused', 'true');
    await expect(page.getByRole('tab').nth(index)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('x');
  }
  expect(await writes.jsonValue()).toEqual([
    ['session-1', 'x'],
    ['mock-session-2', 'x'],
  ]);
});

async function openNestedPanes(page: Page): Promise<Locator> {
  await page.goto('/?sessions=1');
  const panes = page.locator('[data-pane-id]');
  await expect(page.locator('.xterm-helper-textarea')).toBeFocused();
  await page.keyboard.press('Control+Shift+D');
  await expect(panes.nth(1).locator('.xterm-helper-textarea')).toBeFocused();
  await page.keyboard.press('Control+Shift+E');
  await expect(panes.nth(2).locator('.xterm-helper-textarea')).toBeFocused();
  return panes;
}

async function confirmClose(page: Page): Promise<void> {
  await page
    .getByRole('alertdialog', { name: '操作确认' })
    .getByRole('button', { name: '关闭终端', exact: true })
    .click();
}

async function closeFocusedPane(page: Page): Promise<void> {
  await page.getByRole('button', { name: '关闭窗格' }).click();
  await confirmClose(page);
}

test('关闭最后一个窗格保留隐藏会话和新输出，显式选择后才接收输入', async ({ page }) => {
  await page.goto('/?sessions=3');
  const pane = page.locator('[data-pane-id]');
  const tabs = page.getByRole('tab');
  await expect(pane.locator('.xterm-helper-textarea')).toBeFocused();
  const writes = await observeWrites(page);
  await page.evaluate(() => window.__synapseMockTerminalOutput?.('session-2', 'pending-2'));
  await page.getByRole('button', { name: '关闭窗格' }).click();
  const message = await page.getByRole('alertdialog').innerText();
  await confirmClose(page);
  await expect(tabs).toHaveCount(2);
  await page.keyboard.press('x');
  expect(await writes.jsonValue()).toEqual([]);
  expect(message).toContain('窗格将留空');
  await expect(pane).toHaveAttribute('data-session-id', '');
  await expect(pane).toBeFocused();
  await expect(page.getByRole('tab', { selected: true })).toHaveCount(0);
  await expect(tabs.first()).toHaveAccessibleDescription(/有新输出/);

  await page.keyboard.press('Control+Shift+Tab');
  await page.keyboard.press('y');
  expect(await writes.jsonValue()).toEqual([['session-3', 'y']]);
  await page.keyboard.press('Control+w');
  await confirmClose(page);
  await expect(pane).toHaveAttribute('data-session-id', 'session-2');
  await expect(pane.locator('.xterm-helper-textarea')).toBeFocused();
  await expect(pane.locator('.xterm-rows')).toContainText('pending-2');
});

for (const count of [1, 3]) {
  test(`从空窗格切换到首尾会话，首键只写入所选目标（${count} 项）`, async ({ page }) => {
    await page.goto(`/?sessions=${count}`);
    const panes = page.locator('[data-pane-id]');
    const empty = page.getByRole('button', { name: '收起空窗格' });
    await expect(panes.first().locator('.xterm-helper-textarea')).toBeFocused();
    await page.keyboard.press('Control+Shift+D');
    await expect(panes.nth(1).locator('.xterm-helper-textarea')).toBeFocused();
    await page.keyboard.press('Control+w');
    await confirmClose(page);
    await expect(empty).toBeFocused();
    const writes = await observeWrites(page);

    await page.keyboard.press('Control+Tab');
    await expect(panes.first().locator('.xterm-helper-textarea')).toBeFocused();
    await expect(panes.nth(1)).toHaveAttribute('data-session-id', '');
    await page.keyboard.press('Control+Alt+ArrowRight');
    await expect(empty).toBeFocused();
    await page.keyboard.press('Control+Shift+Tab');
    await page.keyboard.press('x');
    expect(await writes.jsonValue()).toEqual([[`session-${count}`, 'x']]);
    await expect(page.getByRole('tab').last()).toHaveAttribute('aria-selected', 'true');
    await expect(panes).toHaveCount(2);
    await expect(panes.first()).toHaveAttribute('data-session-id', 'session-1');
  });
}

for (const closing of ['右下', '右上'] as const) {
  test(`关闭${closing}窗格后，首键只写入接管右侧的 Session`, async ({ page }) => {
    const panes = await openNestedPanes(page);
    const target = closing === '右下' ? panes.nth(1) : panes.nth(2);
    const targetId = await target.getAttribute('data-session-id');
    if (closing === '右上') {
      await page.keyboard.press('Control+Alt+ArrowUp');
      await expect(panes.nth(1).locator('.xterm-helper-textarea')).toBeFocused();
    }
    const writes = await observeWrites(page);
    await closeFocusedPane(page);
    await expect(panes).toHaveCount(2);
    await page.keyboard.press('x');
    expect(await writes.jsonValue()).toEqual([[targetId, 'x']]);
    await expect(panes.nth(1)).toHaveAttribute('data-focused', 'true');
    await expect(panes.nth(1).locator('.xterm-helper-textarea')).toBeFocused();
    await expect(page.getByRole('tab').nth(1)).toHaveAttribute('aria-selected', 'true');
  });
}

test('移除窗格后右侧嵌套区域保持顺序且从左侧窗格接焦', async ({ page }) => {
  const panes = await openNestedPanes(page);
  await page.keyboard.press('Control+Alt+ArrowUp');
  await expect(panes.nth(1).locator('.xterm-helper-textarea')).toBeFocused();
  await page.keyboard.press('Control+Shift+D');
  await expect(panes.nth(2).locator('.xterm-helper-textarea')).toBeFocused();
  const bindings = () =>
    panes.evaluateAll((elements) => elements.map((element) => element.dataset.sessionId));
  const ids = await bindings();
  await page.keyboard.press('Control+Alt+ArrowDown');
  await expect(panes.nth(3).locator('.xterm-helper-textarea')).toBeFocused();
  const writes = await observeWrites(page);
  await closeFocusedPane(page);
  await expect(panes).toHaveCount(3);
  await page.keyboard.press('x');
  expect(await writes.jsonValue()).toEqual([[ids[1], 'x']]);
  expect(await bindings()).toEqual(ids.slice(0, 3));
  await expect(panes.nth(1).locator('.xterm-helper-textarea')).toBeFocused();
  await expect(page.getByRole('tab').nth(1)).toHaveAttribute('aria-selected', 'true');
});

async function closeSessionInPlace(page: Page, panes: Locator) {
  const writes = await observeWrites(page);
  await page.keyboard.press('Control+w');
  await confirmClose(page);
  await expect(panes).toHaveCount(3);
  await expect(page.getByRole('tab')).toHaveCount(2);
  await expect(page.getByRole('button', { name: '收起空窗格' })).toBeFocused();
  await page.keyboard.press('x');
  expect(await writes.jsonValue()).toEqual([]);
  return writes;
}

test('空窗格的查找快捷键不会在切换后弹出查找框或截走 Escape', async ({ page }) => {
  const panes = await openNestedPanes(page);
  const writes = await closeSessionInPlace(page, panes);
  await page.keyboard.press('Control+f');
  await page.keyboard.press('Control+Tab');
  await expect(panes.first().locator('.xterm-helper-textarea')).toBeFocused();
  await expect(page.getByRole('search')).toHaveCount(0);
  await page.keyboard.press('Escape');
  expect(await writes.jsonValue()).toEqual([['session-1', '\x1b']]);
  await page.keyboard.press('Control+f');
  await expect(page.getByLabel('搜索终端输出')).toBeFocused();
});

test('空窗格接管右侧时接焦且普通字符零写入', async ({ page }) => {
  const panes = await openNestedPanes(page);
  await page.keyboard.press('Control+Alt+ArrowUp');
  await expect(panes.nth(1).locator('.xterm-helper-textarea')).toBeFocused();
  const writes = await closeSessionInPlace(page, panes);
  await page.keyboard.press('Control+Alt+ArrowDown');
  await expect(panes.nth(2).locator('.xterm-helper-textarea')).toBeFocused();
  await closeFocusedPane(page);
  await expect(panes).toHaveCount(2);
  await expect(page.getByRole('button', { name: '收起空窗格' })).toBeFocused();
  await page.keyboard.press('y');
  expect(await writes.jsonValue()).toEqual([]);
  await expect(panes.nth(1)).toHaveAttribute('data-focused', 'true');
});

test('仅关闭 Session 后长按 Enter 收起空窗格，松开后首键只写入右上 Session', async ({ page }) => {
  const panes = await openNestedPanes(page);
  const rightId = await panes.nth(1).getAttribute('data-session-id');
  const writes = await closeSessionInPlace(page, panes);
  await page.keyboard.down('Enter');
  await expect(panes).toHaveCount(2);
  await expect(panes.nth(1).locator('.xterm-helper-textarea')).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect(await writes.jsonValue()).toEqual([]);
  await page.keyboard.press('y');
  expect(await writes.jsonValue()).toEqual([[rightId, 'y']]);
  await expect(panes.nth(1).locator('.xterm-helper-textarea')).toBeFocused();
  await expect(page.getByRole('tab')).toHaveCount(2);
});

test('长按 Enter 拆分和关闭窗格，重复事件不写入新终端或取消关闭确认', async ({ page }) => {
  await page.goto('/?sessions=1');
  await expect(page.locator('.xterm-helper-textarea')).toBeFocused();
  const writes = await observeWrites(page);
  await page.getByRole('button', { name: '向右拆分窗格' }).focus();
  await page.keyboard.down('Enter');
  await expect(
    page.locator('[data-pane-id]').nth(1).locator('.xterm-helper-textarea'),
  ).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect(await writes.jsonValue()).toEqual([]);
  await page.getByRole('button', { name: '关闭窗格' }).focus();
  await page.keyboard.down('Enter');
  const cancel = page.getByRole('button', { name: '取消', exact: true });
  await expect(cancel).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByRole('tab')).toHaveCount(2);
});

test('方向键进入空窗格后不再输入旧终端，收起保留相邻 Session', async ({ page }) => {
  await page.goto('/?sessions=1');
  await expect(page.locator('.xterm-helper-textarea')).toBeFocused();
  await page.keyboard.press('Control+Shift+D');
  const panes = page.locator('[data-pane-id]');
  await expect(panes).toHaveCount(2);
  await expect(panes.last().locator('.xterm-helper-textarea')).toBeFocused();
  await page.keyboard.press('Control+w');
  await confirmClose(page);
  await expect(page.getByRole('tab')).toHaveCount(1);
  await expect(panes).toHaveCount(2);
  await panes
    .first()
    .locator('.xterm-screen')
    .click({ position: { x: 50, y: 80 } });
  await expect(panes.first().locator('.xterm-helper-textarea')).toBeFocused();
  const writes = await observeWrites(page);
  await page.keyboard.press('Control+Alt+ArrowRight');
  await expect(page.getByRole('button', { name: '收起空窗格' })).toBeFocused();
  await page.keyboard.press('x');
  await page.keyboard.press('Enter');
  await expect(panes).toHaveCount(1);
  await expect(panes).toHaveAttribute('data-session-id', 'session-1');
  await expect(panes.locator('.xterm-helper-textarea')).toBeFocused();
  expect(await writes.jsonValue()).toEqual([]);
});

test('最小分屏显示同名会话后缀，关闭后新建和收起均可直接操作', async ({ page }) => {
  const panes = await openNestedPanes(page);
  const last = panes.last();
  await page.setViewportSize({ width: 360, height: 600 });
  for (let i = 0; i < 5; i += 1) {
    await page.getByRole('separator', { name: '调整左右窗格比例' }).press('ArrowRight');
    await page.getByRole('separator', { name: '调整上下窗格比例' }).press('ArrowDown');
  }
  await page.keyboard.press('Control+3');
  await expect(last).toHaveCSS('width', '144px');
  await expect(last).toHaveCSS('height', '180px');
  await closeSessionInPlace(page, panes);
  await expectCenterHit(last.getByRole('button', { name: '在此窗格新建终端会话' }));
  await expectCenterHit(last.getByRole('button', { name: '收起空窗格' }));
  await expect(panes.first().locator('.pane-session-id')).toHaveText('…on-1');
  await expect(panes.nth(1).locator('.pane-session-id')).toHaveText('…on-2');
});

for (const banner of ['外部执行', '终态'] as const) {
  test(`最小窗格的${banner}横幅给终端适配和查找操作保留空间`, async ({ page }) => {
    await observeTerminalResizes(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(
      banner === '外部执行' ? '/?sessions=1&mcpEnabled=true' : '/?sessions=1&stale=1',
    );
    const panes = page.locator('[data-pane-id]');
    const first = panes.first();
    await expect(first).toHaveAttribute('data-session-id', 'session-1');
    await page.keyboard.press('Control+Shift+D');
    await expect(panes).toHaveCount(2);
    await page.keyboard.press('Control+Alt+ArrowLeft');
    await expect(first).toHaveAttribute('data-focused', 'true');
    await page.keyboard.press('Control+Shift+E');
    await expect(panes).toHaveCount(3);
    await page.setViewportSize({ width: 360, height: 600 });
    const horizontal = page.getByRole('separator', { name: '调整左右窗格比例' });
    const vertical = page.getByRole('separator', { name: '调整上下窗格比例' });
    for (let i = 0; i < 5; i += 1) {
      await horizontal.press('ArrowLeft');
      await vertical.press('ArrowUp');
    }
    await page.keyboard.press('Control+1');
    await expect(first).toHaveAttribute('data-focused', 'true');
    await expect(first).toHaveCSS('width', '144px');
    await expect(first).toHaveCSS('height', '180px');
    if (banner === '外部执行') {
      await verifyExecutionLayout(page, first, LONG_EXTERNAL_COMMAND);
    } else {
      await expectCenterHit(first.getByRole('button', { name: '关闭', exact: true }));
      await expectCenterHit(first.getByRole('button', { name: '重新启动', exact: true }));
    }
    const surface = first.locator('.terminal-surface');
    await expect
      .poll(() => surface.evaluate((element) => element.clientWidth))
      .toBeGreaterThanOrEqual(80);
    await expect
      .poll(() => surface.evaluate((element) => element.clientHeight))
      .toBeGreaterThanOrEqual(40);
    await page.keyboard.press('Control+f');
    await expectCenterHit(first.getByLabel('搜索终端输出'));
    await expectCenterHit(first.getByRole('button', { name: '关闭搜索' }));
  });
}
