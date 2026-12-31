import { expect, test, type Page } from '@playwright/test';

interface UpdateRetryProbe {
  mode: 'fail' | 'pending';
  reads: number;
  checks: number;
  forbidden: string[];
  history: string[];
  settle(outcome: 'available' | 'cooldown' | 'reject'): void;
}

declare global {
  interface Window {
    updateRetryProbe: UpdateRetryProbe;
  }
}

const initialReads = process.env.NODE_ENV === 'production' ? 1 : 2;
const baseTime = Date.parse('2026-01-01T00:00:00Z');
const stateProbeScript = `
import { createMockDesktopApi } from '/src/renderer/mock-api.ts';
const mock = createMockDesktopApi();
window.synapseTerm = mock;
const listeners = new Set();
const pending = [];
const probe = window.updateRetryProbe = {
  mode: 'fail', reads: 0, checks: 0, forbidden: [], history: [],
};
const idle = {
  phase: 'idle', currentVersion: '1.0.0', automaticChecks: false,
  lastCheckedAt: null, nextCheckAt: null, candidate: null,
  progress: null, unsupportedReason: null, error: null,
};
const available = {
  ...idle, phase: 'available',
  candidate: { id: 'candidate', version: '1.2.3', releaseNotes: '本次更新说明' },
};
const cooldown = {
  ...idle, phase: 'error', error: { stage: 'check', message: '模拟检查失败' },
  lastCheckedAt: new Date().toISOString(), nextCheckAt: Date.now() + 30000,
};
probe.settle = (outcome) => {
  for (const read of pending.splice(0)) {
    probe.history.push('settle ' + read.id + ' ' + outcome);
    if (outcome === 'reject') read.reject(new Error('本机读取暂时失败'));
    else read.resolve(structuredClone(outcome === 'cooldown' ? cooldown : available));
  }
};
mock.updates.getState = () => {
  const id = ++probe.reads;
  probe.history.push('read ' + id + ' ' + probe.mode);
  if (probe.mode === 'fail') return Promise.reject(new Error('本机读取暂时失败'));
  return new Promise((resolve, reject) => pending.push({ id, resolve, reject }));
};
mock.updates.onChanged = (listener) => {
  listeners.add(listener);
  probe.history.push('subscribe');
  return () => { listeners.delete(listener); probe.history.push('unsubscribe'); };
};
mock.updates.check = async () => {
  probe.checks++;
  probe.history.push('explicit check');
  for (const listener of listeners) listener(structuredClone(idle));
  return structuredClone(idle);
};
for (const name of ['download', 'cancel', 'install', 'getInstallImpact', 'setAutomaticChecks']) {
  mock.updates[name] = async () => { probe.forbidden.push(name); throw new Error('越界操作'); };
}
`;

async function injectStateFailure(page: Page, baseURL: string | undefined) {
  const errors: string[] = [];
  const externalRequests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(baseURL!).origin) {
      externalRequests.push(url.origin);
      await route.abort();
    } else if (url.pathname.endsWith('/renderer-main.tsx')) {
      const response = await route.fetch();
      await route.fulfill({ response, body: stateProbeScript + (await response.text()) });
    } else {
      await route.continue();
    }
  });
  return { errors, externalRequests };
}

async function selectCategory(page: Page, name: string): Promise<void> {
  await page
    .getByRole('navigation', { name: '设置分类' })
    .getByRole('button', { name, exact: true })
    .click();
}

async function reopenSettings(page: Page): Promise<void> {
  await page.getByRole('button', { name: '返回工作区', exact: true }).click();
  await page.getByRole('button', { name: '设置', exact: true }).click();
}

async function readCounts(page: Page) {
  return page.evaluate(() => ({
    reads: window.updateRetryProbe.reads,
    checks: window.updateRetryProbe.checks,
    forbidden: window.updateRetryProbe.forbidden,
  }));
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [360, 1280]) {
    test(`${scheme} ${width} 常驻 App 的读取失败可重试且键鼠重复操作仅读取一次`, async ({
      page,
      baseURL,
    }, testInfo) => {
      await page.setViewportSize({ width, height: width === 360 ? 600 : 720 });
      await page.emulateMedia({ colorScheme: scheme });
      const diagnostics = await injectStateFailure(page, baseURL);
      await page.goto('/?sessions=1');
      await expect(page.getByRole('tab')).toHaveCount(1);
      await page.getByRole('button', { name: '设置', exact: true }).click();
      await page.getByRole('radio', { name: scheme === 'light' ? '浅色' : '深色' }).check();
      await selectCategory(page, '通用');
      const updates = page.getByRole('region', { name: '软件更新' });
      const status = updates.locator('.update-status');
      const retry = updates.getByRole('button', { name: '重试读取更新状态', exact: true });
      const pending = updates.getByRole('button', { name: '正在读取更新状态…', exact: true });
      await expect(status).toHaveText('无法读取更新状态');
      for (let attempt = 0; attempt < 3; attempt++) {
        await selectCategory(page, '外观');
        await selectCategory(page, '通用');
      }
      await reopenSettings(page);
      expect(await readCounts(page)).toEqual({ reads: initialReads, checks: 0, forbidden: [] });
      await status.focus();
      await expect(status).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(retry).toBeFocused();
      await expect(retry).toBeEnabled();
      expect(
        await retry.evaluate((element) => {
          const bounds = element.getBoundingClientRect();
          return element.contains(
            document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2),
          );
        }),
      ).toBe(true);
      await page.screenshot({ path: testInfo.outputPath('error-keyboard.png') });
      await page.evaluate(() => {
        window.updateRetryProbe.mode = 'pending';
      });
      await retry.dblclick();
      await expect(pending).toBeDisabled();
      await expect(pending).toHaveAttribute('aria-busy', 'true');
      await pending.evaluate((element: HTMLButtonElement) => {
        element.click();
        element.click();
      });
      await selectCategory(page, '外观');
      await selectCategory(page, '通用');
      await expect(pending).toBeDisabled();
      await reopenSettings(page);
      await expect(pending).toBeDisabled();
      expect(await readCounts(page)).toEqual({ reads: initialReads + 1, checks: 0, forbidden: [] });
      await page.screenshot({ path: testInfo.outputPath('pending.png') });
      await page.evaluate(() => window.updateRetryProbe.settle('reject'));
      await expect(status).toHaveText('无法读取更新状态');
      await retry.focus();
      await page.keyboard.down('Enter');
      await page.keyboard.down('Enter');
      await page.keyboard.up('Enter');
      await page.keyboard.press('Space');
      await expect(pending).toBeDisabled();
      expect(await readCounts(page)).toEqual({ reads: initialReads + 2, checks: 0, forbidden: [] });
      await page.evaluate(() => window.updateRetryProbe.settle('reject'));
      await expect(status).toHaveText('无法读取更新状态');
      await retry.focus();
      await page.keyboard.down('Space');
      await page.keyboard.down('Space');
      await page.keyboard.up('Space');
      await page.keyboard.press('Enter');
      await expect(pending).toBeDisabled();
      await expect(pending).toHaveAttribute('aria-busy', 'true');
      expect(await readCounts(page)).toEqual({ reads: initialReads + 3, checks: 0, forbidden: [] });
      await page.evaluate(() => window.updateRetryProbe.settle('available'));
      await expect(status).toHaveText('新版本 1.2.3 可用');
      await expect(updates.locator('.update-version > span')).toHaveText('Synapse Term 1.0.0');
      await expect(updates.getByLabel('自动检查更新')).not.toBeChecked();
      await expect(updates.getByRole('button', { name: '下载更新', exact: true })).toBeEnabled();
      await expect(page.locator('.update-nav-indicator')).toHaveCount(1);
      await expect(page.locator('.update-indicator')).toHaveCount(1);
      expect(
        await updates.evaluate((element) => {
          const bounds = element.getBoundingClientRect();
          return (
            element.scrollWidth <= element.clientWidth &&
            bounds.left >= 0 &&
            bounds.right <= window.innerWidth
          );
        }),
      ).toBe(true);
      await page.screenshot({ path: testInfo.outputPath('recovered.png') });
      await reopenSettings(page);
      await expect(status).toHaveText('新版本 1.2.3 可用');
      expect(await readCounts(page)).toEqual({ reads: initialReads + 3, checks: 0, forbidden: [] });
      expect(diagnostics).toEqual({ errors: [], externalRequests: [] });
      await testInfo.attach('local-read-history', {
        body: JSON.stringify(await page.evaluate(() => window.updateRetryProbe.history)),
        contentType: 'application/json',
      });
    });
  }
}

test('重读本机状态恢复绝对冷却期限，满 30 秒后才能显式检查', async ({ page, baseURL }) => {
  const diagnostics = await injectStateFailure(page, baseURL);
  await page.clock.setFixedTime(baseTime);
  await page.goto('/?sessions=1');
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await selectCategory(page, '通用');
  const updates = page.getByRole('region', { name: '软件更新' });
  await expect(updates.locator('.update-status')).toHaveText('无法读取更新状态');
  await page.clock.setFixedTime(baseTime + 5_000);
  await page.evaluate(() => {
    window.updateRetryProbe.mode = 'pending';
  });
  await updates.getByRole('button', { name: '重试读取更新状态', exact: true }).click();
  await page.evaluate(() => window.updateRetryProbe.settle('cooldown'));
  await expect(updates.getByRole('timer')).toHaveText('25 秒后可再次检查');
  const check = updates.getByRole('button', { name: '重试检查', exact: true });
  await expect(check).toBeDisabled();
  await check.evaluate((element: HTMLButtonElement) => {
    element.click();
    element.click();
  });
  await selectCategory(page, '外观');
  await page.clock.setFixedTime(baseTime + 29_999);
  await selectCategory(page, '通用');
  await expect(updates.getByRole('timer')).toHaveText('1 秒后可再次检查');
  await reopenSettings(page);
  await expect(updates.getByRole('timer')).toHaveText('1 秒后可再次检查');
  await expect(check).toBeDisabled();
  expect(await readCounts(page)).toEqual({ reads: initialReads + 1, checks: 0, forbidden: [] });
  await page.clock.setFixedTime(baseTime + 30_000);
  await expect(check).toBeEnabled();
  await check.evaluate((element: HTMLButtonElement) => {
    element.click();
    element.click();
  });
  expect(await readCounts(page)).toEqual({ reads: initialReads + 1, checks: 1, forbidden: [] });
  await expect(updates.getByLabel('自动检查更新')).not.toBeChecked();
  expect(diagnostics).toEqual({ errors: [], externalRequests: [] });
});
