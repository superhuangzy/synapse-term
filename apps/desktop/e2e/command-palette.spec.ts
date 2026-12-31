import { expect, test } from '@playwright/test';

test('opens the command palette from the terminal, runs search, and returns focus', async ({
  page,
}) => {
  await page.goto('/?sessions=1');
  const terminalInput = page.getByRole('textbox', { name: 'Terminal input' });
  await expect(terminalInput).toBeFocused();

  await page.keyboard.press('Control+Shift+P');
  const palette = page.getByRole('dialog', { name: '命令面板' });
  await expect(palette).toBeVisible();
  const search = palette.getByRole('combobox', { name: '搜索命令' });
  await expect(search).toBeFocused();

  await search.fill('搜索');
  await expect(palette.getByRole('option')).toHaveCount(1);
  await expect(palette.getByRole('option')).toContainText('搜索终端');

  await page.keyboard.press('Enter');
  await expect(palette).toHaveCount(0);
  await expect(page.getByRole('search')).toBeVisible();
  await expect(page.getByLabel('搜索终端输出')).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('search')).toHaveCount(0);
  await expect(terminalInput).toBeFocused();
});

test('点击遮罩取消命令面板后，首键只写入活动终端一次', async ({ page }) => {
  await page.goto('/?sessions=2');
  const terminal = page.getByRole('textbox', { name: 'Terminal input' });
  await expect(terminal).toBeFocused();
  const writes = await page.evaluateHandle(() => {
    const data: [string, string][] = [];
    window.__synapseMockTerminalWrite = (id, text) => data.push([id, text]);
    return data;
  });

  await page.keyboard.press('Control+f');
  await expect(page.getByLabel('搜索终端输出')).toBeFocused();
  await page.keyboard.press('Control+Shift+P');
  await page.getByRole('combobox', { name: '搜索命令' }).fill('切换');
  await page.mouse.click(5, 5);
  await page.keyboard.press('x');

  expect(await writes.jsonValue()).toEqual([['session-1', 'x']]);
  await expect(terminal).toBeFocused();
});

test('取消命令面板后可以在设置的原选区继续输入', async ({ page }) => {
  await page.goto('/?sessions=1');
  await page.getByRole('button', { name: '设置', exact: true }).click();
  const settings = page.getByTestId('settings-workspace');
  await settings.getByLabel('启用自定义配色').check();
  const field = settings.getByLabel('前景色 输入', { exact: true });
  await field.fill('#123456');
  await expect(field).toHaveValue('#123456');

  await field.press('End');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Control+Shift+P');
  const search = page.getByRole('combobox', { name: '搜索命令' });
  await search.fill('返回');
  await page.keyboard.press('Escape');
  await expect(field).toBeFocused();
  await page.keyboard.press('7');
  await expect(field).toHaveValue('#123457');
});

test('设置页没有可恢复的控件时，取消命令面板回到当前分类', async ({ page }) => {
  await page.goto('/?sessions=1');
  await expect(page.getByRole('textbox', { name: 'Terminal input' })).toBeFocused();
  await page.keyboard.press('Control+,');
  const settings = page.getByTestId('settings-workspace');
  await expect(settings).toBeVisible();
  await page.keyboard.press('Control+Shift+P');
  await expect(page.getByRole('combobox', { name: '搜索命令' })).toBeFocused();
  await page.keyboard.press('Control+Shift+P');
  await expect(settings.getByRole('button', { name: '外观', exact: true })).toBeFocused();
});

test('点击命令面板提示后遇到审批超时，仍能继续搜索再取消', async ({ page }) => {
  await page.goto('/?sessions=1');
  const terminal = page.getByRole('textbox', { name: 'Terminal input' });
  await expect(terminal).toBeFocused();
  await page.keyboard.press('Control+Shift+P');
  const search = page.getByRole('combobox', { name: '搜索命令' });
  await search.fill('切');
  await page.getByText('Esc 关闭', { exact: true }).click();

  await page.evaluate(() => {
    // 卡片刚接焦就按 Esc，覆盖下一帧前仍由旧界面处理快捷键的竞态。
    document.addEventListener(
      'focusin',
      () => {
        queueMicrotask(() => {
          const escape = new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true,
          });
          document.activeElement?.dispatchEvent(escape);
        });
      },
      { once: true },
    );
    window.__synapseMockMcpApproval?.('review');
  });
  const approval = page.getByRole('dialog', { name: 'MCP 审批' });
  await expect(approval.locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(approval).toBeVisible();
  await expect(search).toBeVisible();
  await page.evaluate(() => window.__synapseMockMcpTimeout?.());
  await expect(approval).toHaveCount(0);
  await expect(search).toBeFocused();
  await page.keyboard.press('x');
  await expect(search).toHaveValue('切x');
  await page.keyboard.press('Escape');
  await expect(terminal).toBeFocused();
});

test('方向键滚动命令列表时，静止的鼠标不会改选命令', async ({ page }) => {
  await page.goto('/?sessions=3');
  await expect(page.getByRole('textbox', { name: 'Terminal input' })).toBeFocused();
  await page.keyboard.press('Control+Shift+P');
  const search = page.getByRole('combobox', { name: '搜索命令' });
  const list = page.getByRole('listbox', { name: '命令列表' });
  const selected = list.getByRole('option', { selected: true });
  await list.getByRole('option', { name: /下一个会话/ }).hover();
  await expect(selected).toContainText('下一个会话');
  for (let i = 0; i < 3; i++) await search.press('ArrowUp');
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await expect(selected).toContainText('重置字号');
  await expect(search).toHaveAttribute(
    'aria-activedescendant',
    await selected.evaluate((el) => el.id),
  );
  await search.press('ArrowDown');
  await expect(selected).toContainText('新建会话');
  await expect(selected).toBeInViewport({ ratio: 1 });
  await search.press('Enter');
  await expect(page.getByRole('dialog', { name: '新建终端会话' })).toBeVisible();
});

test('右键、中键和拖出选项松开均不共享，完成点击才共享当前会话', async ({ page }) => {
  await page.goto('/?sessions=1');
  await expect(page.getByRole('textbox', { name: 'Terminal input' })).toBeFocused();
  await page.keyboard.press('Control+Shift+P');
  const search = page.getByRole('combobox', { name: '搜索命令' });
  // Linux 使用鼠标中键粘贴最近选区，先为本用例建立独立选区。
  await search.fill('6');
  await search.press('Shift+ArrowLeft');
  await search.press('ArrowRight');
  await search.fill('共享');
  const share = page.getByRole('option', { name: '共享当前会话' });
  const shared = page.getByRole('tab').getByLabel('已共享到 MCP');
  for (const button of ['right', 'middle'] as const) {
    await share.click({ button });
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('共享');
    await expect(shared).toHaveCount(0);
  }
  await share.hover();
  await page.mouse.down();
  await page.mouse.move(5, 5);
  await page.mouse.up();
  await expect(search).toBeFocused();
  await expect(shared).toHaveCount(0);
  await share.click();
  await expect(page.getByRole('dialog', { name: '共享终端会话' })).toBeVisible();
  await expect(shared).toHaveCount(1);
});

test('toggles with the same shortcut and creates a session from the palette', async ({ page }) => {
  await page.goto('/');

  await page.keyboard.press('Control+Shift+P');
  const palette = page.getByRole('dialog', { name: '命令面板' });
  await expect(palette).toBeVisible();
  await page.keyboard.press('Control+Shift+P');
  await expect(palette).toHaveCount(0);

  await page.keyboard.press('Control+Shift+P');
  await palette.getByRole('combobox', { name: '搜索命令' }).fill('新建');
  await page.keyboard.press('Enter');

  await expect(palette).toHaveCount(0);
  const form = page.getByRole('dialog', { name: '新建终端会话' });
  await expect(form).toBeVisible();
  await expect(form.getByLabel('Session Alias')).toBeFocused();
  await form.getByRole('button', { name: '创建会话' }).click();
  await expect(page.getByRole('tab')).toHaveCount(1);
});

test('keeps session commands visible but disabled in an empty workspace', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Control+Shift+P');
  const palette = page.getByRole('dialog', { name: '命令面板' });
  await palette.getByRole('combobox', { name: '搜索命令' }).fill('关闭当前');

  const option = palette.getByRole('option');
  await expect(option).toHaveCount(1);
  await expect(option).toHaveAttribute('aria-disabled', 'true');
  await expect(option).toContainText('当前没有活动 Session');

  await page.keyboard.press('Enter');
  await expect(palette).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);

  await page.keyboard.press('Escape');
  await expect(palette).toHaveCount(0);
  await expect(page.getByRole('button', { name: '快速新建终端会话' })).toBeFocused();
});
