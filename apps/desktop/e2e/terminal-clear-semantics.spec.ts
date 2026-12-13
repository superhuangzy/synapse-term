import { expect, test, type Page } from '@playwright/test';

const terminalSelector = '#active-terminal-panel .xterm:visible';
const rowsSelector = '#active-terminal-panel .xterm-rows';

async function emitOutput(page: Page, data: string): Promise<void> {
  await page.evaluate((chunk) => {
    window.__synapseMockTerminalOutput?.('session-1', chunk);
  }, data);
}

async function scrollbarState(
  page: Page,
): Promise<{ visible: boolean; sliderHeight: number; trackHeight: number }> {
  return page.evaluate(() => {
    const bar = document.querySelector('.xterm-scrollable-element .scrollbar.vertical');
    const slider = bar?.firstElementChild;
    return {
      visible: bar?.classList.contains('visible') ?? false,
      sliderHeight: (slider as HTMLElement | null)?.offsetHeight ?? 0,
      trackHeight: (bar as HTMLElement | null)?.offsetHeight ?? 0,
    };
  });
}

test('2J 保留滚动历史，3J 清除历史，同一块内文本与清屏顺序不倒置', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 420 });
  await page.goto('/?sessions=1');
  await expect(page.locator(terminalSelector)).toBeVisible();

  const rows = page.locator(rowsSelector);
  const history = Array.from({ length: 80 }, (_, index) => `history-line-${index}`).join('\r\n');
  await emitOutput(page, `${history}\r\n`);
  await expect.poll(async () => rows.innerText()).toContain('history-line-79');

  await expect
    .poll(async () => {
      const state = await scrollbarState(page);
      return state.visible ? state.trackHeight - state.sliderHeight : 0;
    })
    .toBeGreaterThan(20);

  // 同一输出块先写文本再清屏；旧实现的预清屏会把前序文本倒置到清屏之后。
  await emitOutput(page, 'before-clear\r\n\x1b[2Jafter-clear');
  await expect.poll(async () => rows.innerText()).toContain('after-clear');
  const clearedRows = await rows.innerText();
  expect(clearedRows).not.toContain('before-clear');
  expect(clearedRows).not.toContain('history-line-79');

  // 2J 只清当前屏幕，滚动历史仍在，滚动条仍应有可滚动余量。
  const afterTwoJ = await scrollbarState(page);
  expect(afterTwoJ.visible).toBe(true);
  expect(afterTwoJ.trackHeight - afterTwoJ.sliderHeight).toBeGreaterThan(20);

  await emitOutput(page, '\x1b[3J');
  await expect
    .poll(async () => {
      const state = await scrollbarState(page);
      return state.visible ? state.trackHeight - state.sliderHeight : 0;
    })
    .toBeLessThanOrEqual(2);

  await emitOutput(page, 'post-3j-output');
  await expect.poll(async () => rows.innerText()).toContain('post-3j-output');
});
