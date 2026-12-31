// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DesktopApi } from '../../preload/preload-api.js';
import type { UpdateState } from '../../shared/update-contracts.js';
import { createMockDesktopApi } from '../mock-api.js';
import { SettingsWorkspace, type SettingsCategoryId } from './settings-workspace.js';
import { useHasUpdate } from './use-update-state.js';

let container: HTMLDivElement;
let root: Root;
let api: DesktopApi;
let available: UpdateState;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  api = createMockDesktopApi();
  available = {
    ...(await api.updates.getState()),
    phase: 'available',
    currentVersion: '1.0.0',
    automaticChecks: false,
    candidate: { id: 'candidate', version: '1.2.3', releaseNotes: '本次更新说明' },
  };
  for (const method of [
    'check',
    'download',
    'cancel',
    'getInstallImpact',
    'install',
    'setAutomaticChecks',
  ] as const) {
    vi.spyOn(api.updates, method);
  }
});

afterEach(async () => {
  await act(async () => root.unmount());
  for (const method of [
    'check',
    'download',
    'cancel',
    'getInstallImpact',
    'install',
    'setAutomaticChecks',
  ] as const) {
    expect(api.updates[method]).not.toHaveBeenCalled();
  }
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Workspace({ category }: { category?: SettingsCategoryId | undefined }) {
  const hasUpdate = useHasUpdate(api.updates);
  return (
    <>
      <output aria-label="工作区更新提示">{hasUpdate ? '有可用更新' : ''}</output>
      {category && (
        <SettingsWorkspace
          activeCategory={category}
          api={api}
          hasUpdate={hasUpdate}
          onBack={vi.fn()}
          onSelectCategory={vi.fn()}
        />
      )}
    </>
  );
}

async function openSettings(category?: SettingsCategoryId): Promise<void> {
  await act(async () => root.render(<Workspace category={category} />));
}

function button(label: string): HTMLButtonElement {
  const target = Array.from(container.querySelectorAll('button')).find(
    (item) => item.textContent === label,
  );
  if (!target) throw new Error(`找不到按钮「${label}」`);
  return target;
}

describe('本机更新状态读取', () => {
  it('常驻订阅首次失败后可从通用页重试，跨分类和重开共享等待及恢复结果', async () => {
    let resume!: (state: UpdateState) => void;
    const pending = new Promise<UpdateState>((resolve) => {
      resume = resolve;
    });
    const getState = vi
      .spyOn(api.updates, 'getState')
      .mockRejectedValueOnce(new Error('本机读取暂时失败'))
      .mockReturnValueOnce(pending);
    await openSettings();
    await openSettings('general');
    expect(container.querySelector('.update-status')?.textContent).toBe('无法读取更新状态');
    for (let attempt = 0; attempt < 3; attempt++) {
      await openSettings('appearance');
      await openSettings('general');
    }
    await openSettings();
    await openSettings('general');
    expect(getState).toHaveBeenCalledTimes(1);
    const retry = button('重试读取更新状态');
    await act(async () => {
      retry.click();
      retry.click();
    });
    const busy = button('正在读取更新状态…');
    expect(busy.disabled).toBe(true);
    expect(busy.getAttribute('aria-busy')).toBe('true');
    await openSettings('appearance');
    await openSettings('general');
    expect(button('正在读取更新状态…').disabled).toBe(true);
    await openSettings();
    await openSettings('general');
    expect(getState).toHaveBeenCalledTimes(2);
    await act(async () => resume(available));
    expect(container.querySelector('.update-status')?.textContent).toBe('新版本 1.2.3 可用');
    expect(container.querySelector('.update-version > span')?.textContent).toBe(
      'Synapse Term 1.0.0',
    );
    expect(container.querySelector<HTMLInputElement>('[aria-label="自动检查更新"]')?.checked).toBe(
      false,
    );
    expect(button('下载更新').disabled).toBe(false);
    expect(container.querySelector('.update-nav-indicator')).not.toBeNull();
    expect(container.querySelector('output')?.textContent).toBe('有可用更新');
    await openSettings();
    await openSettings('general');
    expect(getState).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain('新版本 1.2.3 可用');
  });

  it('读取重试再次失败时保留可聚焦错误与重试入口', async () => {
    const getState = vi
      .spyOn(api.updates, 'getState')
      .mockRejectedValueOnce(new Error('首次读取失败'))
      .mockRejectedValueOnce(new Error('重试读取失败'))
      .mockResolvedValueOnce(available);
    await openSettings('general');
    await act(async () => button('重试读取更新状态').click());
    const status = container.querySelector<HTMLElement>('.update-status');
    expect(status?.textContent).toBe('无法读取更新状态');
    expect(status?.dataset.phase).toBe('error');
    status?.focus();
    expect(document.activeElement).toBe(status);
    const retry = button('重试读取更新状态');
    expect(retry.disabled).toBe(false);
    expect(retry.getAttribute('aria-busy')).toBe('false');
    await act(async () => retry.click());
    expect(getState).toHaveBeenCalledTimes(3);
    expect(container.textContent).toContain('新版本 1.2.3 可用');
  });

  it('重读成功按绝对截止时间恢复检查冷却，往返设置不延长等待', async () => {
    vi.useFakeTimers();
    const startedAt = Date.parse('2026-01-01T00:00:00Z');
    vi.setSystemTime(startedAt);
    const getState = vi
      .spyOn(api.updates, 'getState')
      .mockRejectedValueOnce(new Error('首次读取失败'))
      .mockResolvedValueOnce({
        ...available,
        phase: 'error',
        lastCheckedAt: new Date(startedAt).toISOString(),
        nextCheckAt: startedAt + 30_000,
        error: { stage: 'check', message: '检查更新失败' },
      });
    await openSettings();
    await act(async () => vi.advanceTimersByTimeAsync(5_000));
    await openSettings('general');
    await act(async () => button('重试读取更新状态').click());
    expect(container.querySelector('[role="timer"]')?.textContent).toBe('25 秒后可再次检查');
    expect(button('重试检查').disabled).toBe(true);
    await act(async () => {
      button('重试检查').click();
      button('重试检查').click();
    });
    await openSettings('appearance');
    await act(async () => vi.advanceTimersByTimeAsync(24_999));
    await openSettings('general');
    expect(container.querySelector('[role="timer"]')?.textContent).toBe('1 秒后可再次检查');
    expect(button('重试检查').disabled).toBe(true);
    await openSettings();
    await openSettings('general');
    expect(container.querySelector('[role="timer"]')?.textContent).toBe('1 秒后可再次检查');
    await act(async () => vi.advanceTimersByTimeAsync(1));
    expect(button('重试检查').disabled).toBe(false);
    expect(container.querySelector('[role="timer"]')).toBeNull();
    expect(getState).toHaveBeenCalledTimes(2);
    expect(container.querySelector<HTMLInputElement>('[aria-label="自动检查更新"]')?.checked).toBe(
      false,
    );
  });
});
