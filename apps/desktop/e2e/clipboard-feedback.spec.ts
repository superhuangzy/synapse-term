import { expect, test, type Locator, type Page } from '@playwright/test';

interface ClipboardProbe {
  calls: number;
  mode: 'wait' | 'missing' | 'throw';
  pending: Array<(success: boolean) => void>;
  terminalWrites: number;
  uncaught: number;
}

declare global {
  interface Window {
    __clipboardProbe: ClipboardProbe;
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const probe: ClipboardProbe = {
      calls: 0,
      mode: 'wait',
      pending: [],
      terminalWrites: 0,
      uncaught: 0,
    };
    window.__clipboardProbe = probe;
    window.__synapseMockTerminalWrite = () => {
      probe.terminalWrites++;
    };
    window.addEventListener('error', () => {
      probe.uncaught++;
    });
    window.addEventListener('unhandledrejection', () => {
      probe.uncaught++;
    });
    const clipboard = {
      writeText: (value: string) => {
        probe.calls++;
        if (probe.mode === 'throw') throw new Error(`剪贴板边界异常：${value}`.repeat(20));
        return new Promise<void>((resolve, reject) => {
          probe.pending.push((success) => {
            if (success) resolve();
            else reject(new Error(`剪贴板边界拒绝：${value}`.repeat(20)));
          });
        });
      },
    };
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      get: () => (probe.mode === 'missing' ? undefined : clipboard),
    });
  });
});

async function openSharing(page: Page, index = 0, alreadyShared = false): Promise<void> {
  await page.getByRole('tab').nth(index).click({ button: 'right' });
  await page
    .getByRole('menuitem', { name: alreadyShared ? '查看共享信息' : '共享到 MCP', exact: true })
    .click();
  await expect(page.getByRole('dialog', { name: '共享终端会话' })).toBeVisible();
}

async function closeSharingWithKeyboard(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog', { name: '共享终端会话' });
  await dialog.getByRole('button', { name: '关闭共享信息窗口', exact: true }).focus();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
}

async function openMcpSettings(page: Page): Promise<void> {
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('button', { name: 'MCP 服务', exact: true }).click();
  await page.getByLabel('启用本机 MCP 端点').check();
  await expect(page.getByText('运行状态：运行中', { exact: true })).toBeVisible();
}

async function settle(page: Page, success: boolean, index = 0): Promise<void> {
  await page.evaluate(
    ({ success, index }) => window.__clipboardProbe.pending.splice(index, 1)[0]?.(success),
    { success, index },
  );
}

async function expectCopied(button: Locator, copied: boolean): Promise<void> {
  await expect
    .poll(() =>
      button.evaluate((element) =>
        /已复制/.test([element.textContent, element.getAttribute('title')].join(' ')),
      ),
    )
    .toBe(copied);
}

async function expectHitTarget(button: Locator): Promise<void> {
  await expect(button).toBeInViewport({ ratio: 1 });
  expect(
    await button.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      return element.contains(
        document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2),
      );
    }),
  ).toBe(true);
}

async function expectKeyboardReachable(page: Page, button: Locator): Promise<void> {
  await button.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(button).toBeFocused();
  expect(await button.evaluate((element) => element.matches(':focus-visible'))).toBe(true);
  await expectHitTarget(button);
}

async function expectBoundedCopy(page: Page, button: Locator): Promise<void> {
  await button.click();
  await expect(button).toBeDisabled();
  await expect(button).toHaveAttribute('aria-busy', 'true');
  await expect(button).toContainText('复制中');
  const bounds = await button.boundingBox();
  if (!bounds) throw new Error('复制按钮缺少可点击区域');
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2, {
    clickCount: 2,
  });
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => window.__clipboardProbe.calls)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__clipboardProbe.pending.length)).toBe(1);
}

for (const control of [
  { label: '复制共享提示词块', sharing: true, index: 0 },
  { label: '仅复制裸 ID', sharing: true, index: 1 },
  { label: '复制连接串', sharing: false, index: 0 },
  { label: '复制 Authorization 请求头', sharing: false, index: 0 },
  { label: '复制 Token', sharing: false, index: 0 },
]) {
  test(`${control.label} 等待时防鼠标和键盘重复，三类失败可重试且成功限时恢复`, async ({
    page,
  }) => {
    await page.goto('/?sessions=2');
    if (control.sharing) await openSharing(page);
    else await openMcpSettings(page);
    const button = control.sharing
      ? page.locator('.share-dialog-actions button').nth(control.index)
      : page.getByRole('button', { name: control.label, exact: true });
    await expectBoundedCopy(page, button);
    await settle(page, false);
    await expect(button).toBeEnabled();
    await expect(button).toHaveAttribute('aria-busy', 'false');
    await expect(page.getByRole('alert')).toContainText('复制失败，请重试');
    await expectCopied(button, false);
    await button.click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await settle(page, true);
    await expectCopied(button, true);
    await expect(button).toBeEnabled();
    await expectCopied(button, false);
    for (const mode of ['missing', 'throw'] as const) {
      await page.evaluate((mode) => {
        window.__clipboardProbe.mode = mode;
      }, mode);
      await button.click();
      await expect(button).toBeEnabled();
      await expect(page.getByRole('alert')).toContainText('请重试');
      await expectCopied(button, false);
      await page.evaluate(() => {
        window.__clipboardProbe.mode = 'wait';
      });
      await button.click();
      await expect(page.getByRole('alert')).toHaveCount(0);
      await expect(button).toBeDisabled();
      await expectCopied(button, false);
      await settle(page, true);
      await expectCopied(button, true);
    }
    expect(
      await page.evaluate(() => ({
        uncaught: window.__clipboardProbe.uncaught,
        writes: window.__clipboardProbe.terminalWrites,
      })),
    ).toEqual({ uncaught: 0, writes: 0 });
  });
}

test('Sharing 两种复制独立结算，关窗切换 Session 后旧结果不串入', async ({ page }) => {
  await page.goto('/?sessions=2');
  await openSharing(page);
  const buttons = page.locator('.share-dialog-actions button');
  const share = buttons.nth(0);
  const id = buttons.nth(1);
  await share.click();
  await expect(id).toBeEnabled();
  await id.click();
  await settle(page, true, 1);
  await expectCopied(id, true);
  await expect(share).toBeDisabled();
  await settle(page, true);
  await expectCopied(share, true);
  await expectCopied(id, true);
  await share.click();
  await page.getByRole('button', { name: '关闭共享信息窗口', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '共享终端会话' })).toHaveCount(0);
  await openSharing(page, 1);
  await settle(page, true);
  await expectCopied(share, false);
  await expectCopied(id, false);
  await expect(page.locator('.session-shared-indicator')).toHaveCount(2);
  await share.click();
  await closeSharingWithKeyboard(page);
  await openSharing(page, 0, true);
  await settle(page, false);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expectCopied(share, false);
  expect(await page.evaluate(() => window.__clipboardProbe.terminalWrites)).toBe(0);
});

test('MCP 复制倒序完成、端口变更、分类切换及 Token 吊销后隔离旧反馈', async ({ page }) => {
  await page.goto('/?sessions=2');
  await openMcpSettings(page);
  const endpoint = page.getByRole('button', { name: '复制连接串', exact: true });
  const header = page.getByRole('button', { name: '复制 Authorization 请求头', exact: true });
  const token = page.getByRole('button', { name: '复制 Token', exact: true });
  await endpoint.click();
  await expect(header).toBeEnabled();
  await header.click();
  await expect(token).toBeEnabled();
  await token.click();
  await settle(page, true, 2);
  await settle(page, true, 1);
  await expectCopied(token, true);
  await expectCopied(header, true);
  await settle(page, false);
  await expectCopied(token, true);
  await expectCopied(header, true);
  await expect(page.getByRole('alert')).toContainText('服务地址');
  await endpoint.click();
  const port = page.getByLabel('MCP 服务端口');
  await port.fill('5123');
  await port.press('Enter');
  await expect(page.getByLabel('MCP 连接串')).toHaveValue('http://127.0.0.1:5123/mcp');
  await expect(endpoint).toBeDisabled();
  await expect(endpoint).toHaveAttribute('aria-busy', 'true');
  await expectCopied(header, false);
  await expectCopied(token, false);
  await settle(page, true);
  await expect(endpoint).toBeEnabled();
  await expectCopied(endpoint, false);
  await endpoint.click();
  await page.getByRole('button', { name: '外观', exact: true }).click();
  await page.getByRole('button', { name: 'MCP 服务', exact: true }).click();
  await settle(page, true);
  await expectCopied(endpoint, false);
  await token.click();
  await page.getByRole('button', { name: '吊销', exact: true }).click();
  await expect(page.getByText('运行状态：启动中或端口不可用')).toBeVisible();
  await settle(page, true);
  await expect(token).toBeDisabled();
  await expectCopied(token, false);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await page.evaluate(() => window.__clipboardProbe.terminalWrites)).toBe(0);
});

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [360, 1280]) {
    test(`${scheme} ${width}px 复制等待和错误保持控件可达且无横向溢出`, async ({
      page,
    }, testInfo) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width, height: width === 360 ? 600 : 720 });
      await page.goto('/?sessions=2');
      await page.getByRole('button', { name: '设置', exact: true }).click();
      await page.getByLabel(scheme === 'light' ? '浅色' : '深色', { exact: true }).check();
      await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
      await page.getByRole('button', { name: '返回工作区', exact: true }).click();
      await openSharing(page);
      const buttons = page.locator('.share-dialog-actions button');
      for (const index of [0, 1]) {
        await buttons.nth(index).click();
        await settle(page, false);
      }
      await expect(page.getByRole('alert')).toHaveText([
        '共享提示词块复制失败，请重试。',
        '裸 ID 复制失败，请重试。',
      ]);
      const dialog = page.getByRole('dialog', { name: '共享终端会话' });
      await expect(dialog).toBeInViewport({ ratio: 1 });
      for (const button of await buttons.all()) {
        await expectKeyboardReachable(page, button);
      }
      for (const alert of await page.getByRole('alert').all()) {
        expect(await alert.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(
          0,
        );
      }
      await page.screenshot({ path: testInfo.outputPath(`${scheme}-${width}-sharing-error.png`) });
      await buttons.first().click();
      await expect(buttons.first()).toBeDisabled();
      await expect(buttons.first()).toHaveAttribute('aria-busy', 'true');
      await expectHitTarget(buttons.first());
      await page.screenshot({
        path: testInfo.outputPath(`${scheme}-${width}-sharing-pending.png`),
      });
      await settle(page, true);
      await closeSharingWithKeyboard(page);
      await openMcpSettings(page);
      for (const label of ['复制连接串', '复制 Authorization 请求头', '复制 Token']) {
        const button = page.getByRole('button', { name: label, exact: true });
        await expectKeyboardReachable(page, button);
        await button.click();
        await expect(button).toBeDisabled();
        await expect(button).toHaveAttribute('aria-busy', 'true');
        await expectHitTarget(button);
        expect(
          await button
            .locator('..')
            .evaluate((element) => element.scrollWidth - element.clientWidth),
        ).toBe(0);
        await settle(page, false);
      }
      await expect(page.getByRole('alert')).toHaveText([
        '服务地址 复制失败，请重试。',
        'Authorization 请求头 复制失败，请重试。',
        'Token 复制失败，请重试。',
      ]);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBe(0);
      for (const alert of await page.getByRole('alert').all()) {
        expect(await alert.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(
          0,
        );
      }
      await expectKeyboardReachable(
        page,
        page.getByRole('button', { name: '复制连接串', exact: true }),
      );
      await page.screenshot({ path: testInfo.outputPath(`${scheme}-${width}-settings-error.png`) });
      await page.getByRole('button', { name: '复制 Token', exact: true }).click();
      await page.screenshot({
        path: testInfo.outputPath(`${scheme}-${width}-settings-pending.png`),
      });
      await settle(page, true);
      expect(
        await page.evaluate(() => ({
          uncaught: window.__clipboardProbe.uncaught,
          writes: window.__clipboardProbe.terminalWrites,
        })),
      ).toEqual({ uncaught: 0, writes: 0 });
    });
  }
}
