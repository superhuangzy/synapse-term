import { expect, test, type Page } from '@playwright/test';

async function twoFrames(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

test('切换、拆分和折叠保留阅读位置，4097 次重绘前的标记仍可查找', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?sessions=2');
  const pane = page.locator('[data-pane-id][data-session-id="session-1"]');
  const rows = pane.locator('.xterm-rows');
  await expect(rows).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await twoFrames(page);
  await page.evaluate(() => {
    const output = (data: string): void => window.__synapseMockTerminalOutput?.('session-1', data);
    output('FIRST-MARK\r\n');
    for (let i = 0; i < 4097; i++) output(`\rprogress ${i}`);
    output('\r\n' + Array.from({ length: 90 }, (_, i) => `entry-${i}`).join('\r\n'));
  });
  await expect(rows).toContainText('entry-89');
  await pane.locator('.xterm-screen').hover();
  await page.mouse.wheel(0, -330);
  await expect(rows).not.toContainText('entry-89');
  await twoFrames(page);
  const first = rows.locator(':scope > div').first();
  const reading = await first.innerText();
  expect(reading).toContain('entry-');
  const tabs = page.getByRole('tab');
  await tabs.nth(1).click();
  await expect(pane).toHaveCount(0);
  await page.evaluate(() => window.__synapseMockTerminalOutput?.('session-1', '\r\nwhile-hidden'));
  await tabs.nth(0).click();
  await twoFrames(page);
  await expect(first).toHaveText(reading);
  await page.keyboard.press('Control+Shift+D');
  await expect(page.locator('[data-pane-id]')).toHaveCount(2);
  await twoFrames(page);
  await expect(first).toHaveText(reading);
  await page.getByRole('button', { name: '关闭窗格', exact: true }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: '关闭终端', exact: true })
    .click();
  await expect(page.locator('[data-pane-id]')).toHaveCount(1);
  await twoFrames(page);
  await expect(first).toHaveText(reading);
  await page.keyboard.press('Control+f');
  const search = page.getByRole('textbox', { name: '搜索终端输出' });
  await search.fill('FIRST-MARK');
  await expect(pane.locator('.terminal-search-count')).toHaveText('1/1');
  await search.fill('while-hidden');
  await expect(pane.locator('.terminal-search-count')).toHaveText('1/1');
  await expect(rows).toContainText('while-hidden');
  await page.reload();
  await expect(rows).toBeVisible();
  await page.keyboard.press('Control+f');
  await search.fill('FIRST-MARK');
  await expect(pane.locator('.terminal-search-count')).toHaveText('0/0');
});

test('双窗格查找只统计当前窗格，切换与重开后从第一项开始', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?sessions=1');
  const panes = page.locator('[data-pane-id]');
  await expect(panes.first().locator('.xterm-rows')).toBeVisible();
  await page.keyboard.press('Control+Shift+D');
  await expect(panes).toHaveCount(2);
  const writes = await page.evaluateHandle(() => {
    const data: [string, string][] = [];
    window.__synapseMockTerminalWrite = (id, text) => data.push([id, text]);
    window.__synapseMockTerminalOutput?.('session-1', 'match-one match-one');
    window.__synapseMockTerminalOutput?.('mock-session-2', '\r\nmatch-one match-one match-one');
    return data;
  });
  await expect(panes.nth(1).locator('.xterm-rows')).toContainText('match-one');
  const search = page.getByRole('textbox', { name: '搜索终端输出' });
  const count = page.locator('.terminal-search-count');
  await page.keyboard.press('Control+f');
  await search.fill('match-one');
  await expect(count).toHaveText('1/3');
  await search.press('Enter');
  await expect(count).toHaveText('2/3');
  await search.press('Shift+Enter');
  await expect(count).toHaveText('1/3');
  await page.getByRole('button', { name: '上一匹配项' }).click();
  await expect(count).toHaveText('3/3');
  await page.getByRole('button', { name: '下一匹配项' }).click();
  await expect(count).toHaveText('1/3');
  await page.getByRole('tab').first().click();
  await expect(panes.first().locator('.terminal-search-count')).toHaveText('1/2');
  await page.getByRole('tab').nth(1).click();
  await expect(count).toHaveText('1/3');
  await search.press('Escape');
  await expect(panes.nth(1).locator('.xterm-helper-textarea')).toBeFocused();
  await page.keyboard.press('Control+f');
  await search.fill('match-one');
  await expect(count).toHaveText('1/3');
  expect(await writes.jsonValue()).toEqual([]);
});
