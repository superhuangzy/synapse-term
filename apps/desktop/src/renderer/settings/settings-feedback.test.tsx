// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DesktopApi } from '../../preload/preload-api.js';
import { createMockDesktopApi } from '../mock-api.js';
import { SCHEME_ANSI_PALETTES } from '../theme/theme-palette.js';
import { createMockUpdates } from './mock-updates.js';
import { SettingsWorkspace, type SettingsCategoryId } from './settings-workspace.js';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function openSettings(
  api: DesktopApi,
  category: SettingsCategoryId,
  onSaved = vi.fn(),
): Promise<void> {
  await act(async () => {
    root.render(
      <SettingsWorkspace
        activeCategory={category}
        api={api}
        onBack={vi.fn()}
        onGeneralSettingsChanged={onSaved}
        onSelectCategory={vi.fn()}
        themeScheme="light"
      />,
    );
  });
}

function input(label: string): HTMLInputElement {
  const field = container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
  if (!field) throw new Error(`找不到设置项「${label}」`);
  return field;
}

function button(label: string): HTMLButtonElement {
  const target = Array.from(container.querySelectorAll('button')).find(
    (item) => item.textContent === label,
  );
  if (!target) throw new Error(`找不到按钮「${label}」`);
  return target;
}

describe('设置页生效状态', () => {
  it('同名共享项重排后按每行完整 ID 核对取消共享按钮', async () => {
    const api = createMockDesktopApi();
    const shared = ['b1234', 'a1234', 'xy'].map((id) => ({
      id,
      title: 'build',
      sharedAt: '2026-08-25T00:00:00Z',
    }));
    vi.spyOn(api.mcp, 'listSharedSessions').mockResolvedValue(shared);
    vi.spyOn(api.mcp, 'unshareSession').mockResolvedValue(shared.slice(0, 2).reverse());
    await openSettings(api, 'mcp');
    const checkRows = (ids: string[]): void => {
      const rows = Array.from(container.querySelectorAll('.mcp-shared-row'));
      expect(rows.map((row) => row.querySelector('code')?.textContent)).toEqual(ids);
      expect(rows.map((row) => row.querySelector('button')?.getAttribute('aria-label'))).toEqual(
        ids.map((id) => `取消共享 build（ID 后缀 ${id}）`),
      );
    };
    checkRows(['b1234', 'a1234', 'xy']);
    await act(async () =>
      container.querySelector<HTMLButtonElement>('.mcp-shared-row:last-child button')!.click(),
    );
    checkRows(['a1234', 'b1234']);
  });

  it('取消共享成功后即使服务状态刷新失败，也移除已撤销的目标', async () => {
    const api = createMockDesktopApi();
    const session = await api.sessions.create({
      title: 'build',
      terminalType: 'bash',
      executable: 'bash',
      args: [],
      cwd: '.',
      env: {},
    });
    await api.mcp.shareSession(session.id);
    await openSettings(api, 'mcp');
    vi.spyOn(api.mcp, 'getStatus').mockRejectedValueOnce(new Error('暂时不可用'));
    await act(async () => button('取消共享').click());
    expect(await api.mcp.listSharedSessions()).toHaveLength(0);
    expect(container.textContent).toContain('暂无共享 Session');
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      '未能刷新 MCP 服务状态',
    );
    await act(async () => button('重新加载').click());
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('重新加载期间阻止撤销，避免迟到的共享清单覆盖撤销结果', async () => {
    const api = createMockDesktopApi();
    const shared = [{ id: 'one', title: 'build', sharedAt: '2026-08-25T00:00:00Z' }];
    vi.spyOn(api.mcp, 'listSharedSessions').mockResolvedValue(shared);
    const unshare = vi
      .spyOn(api.mcp, 'unshareSession')
      .mockRejectedValueOnce(new Error('暂时不可用'));
    await openSettings(api, 'mcp');
    await act(async () => button('取消共享').click());
    let resume!: () => void;
    const delayed = new Promise<void>((resolve) => {
      resume = resolve;
    });
    const status = await api.mcp.getStatus();
    vi.spyOn(api.mcp, 'getStatus').mockReturnValueOnce(delayed.then(() => status));
    await act(async () => button('重新加载').click());
    await act(async () => button('取消共享').click());
    await act(async () => resume());
    expect(unshare).toHaveBeenCalledTimes(1);
    await act(async () => button('取消共享').click());
    expect(container.textContent).toContain('暂无共享 Session');
  });

  it('状态读取失败后重试，不显示未生效的端口', async () => {
    const api = createMockDesktopApi();
    vi.spyOn(api.mcp, 'getStatus').mockRejectedValueOnce(new Error('暂时不可用'));
    await openSettings(api, 'mcp');
    expect(container.querySelector('#mcp-port')).toBeNull();
    await act(async () => button('重新加载').click());
    const field = input('MCP 服务端口');
    const saved = field.value;
    vi.spyOn(api.mcp, 'updateSettings').mockRejectedValueOnce(new Error('保存失败'));
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
        field,
        '6789',
      );
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      field.dispatchEvent(new Event('focusout', { bubbles: true }));
    });
    expect(container.textContent).toContain('未能完成 MCP');
    expect(field.value).toBe(saved);
  });
  it('检查快速失败后重进通用页保留剩余秒数，满 30 秒只发起一次重试', async () => {
    vi.useFakeTimers();
    const updates = createMockUpdates('error', () => [], vi.fn());
    const check = vi.spyOn(updates, 'check');
    const api = { ...createMockDesktopApi(), updates };
    await openSettings(api, 'general');
    await openSettings(api, 'appearance');
    await vi.advanceTimersByTimeAsync(5_000);
    await openSettings(api, 'general');
    const retry = button('重试检查');
    expect(retry.disabled).toBe(true);
    expect(container.textContent).toContain('25 秒后可再次检查');
    expect(container.querySelector('a')?.textContent).toContain('GitHub Releases');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(24_999);
      retry.click();
    });
    expect(check).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(retry.disabled).toBe(false);
    expect(container.textContent).not.toContain('秒后可再次检查');
    await act(async () => {
      retry.click();
      retry.click();
      await vi.advanceTimersByTimeAsync(150);
    });
    expect(check).toHaveBeenCalledTimes(1);
    expect(button('重试检查').disabled).toBe(true);
  });

  it('等待下次检查时仍可下载、取消并重新下载更新', async () => {
    vi.useFakeTimers();
    const updates = createMockUpdates('available', () => [], vi.fn());
    await openSettings({ ...createMockDesktopApi(), updates }, 'general');
    await act(async () => {
      button('检查更新').click();
      await vi.advanceTimersByTimeAsync(150);
    });
    expect(button('检查更新').disabled).toBe(true);
    await act(async () => button('下载更新').click());
    await act(async () => button('取消下载').click());
    expect(button('检查更新').disabled).toBe(true);
    await act(async () => {
      button('下载更新').click();
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(button('重启并更新').disabled).toBe(false);
  });

  it.each([
    ['checking', null, []],
    ['verifying', null, ['取消下载']],
    ['ready', null, ['重启并更新']],
    ['installing', null, []],
    ['unsupported', null, []],
    ['error', 'check', ['重试检查']],
    ['error', 'download', ['检查更新', '重新下载']],
    ['error', 'verify', ['检查更新', '重新下载']],
    ['error', 'prepare', ['检查更新', '重新下载', '重启并更新']],
    ['error', 'install', []],
  ] as const)('软件更新处于 %s、失败阶段为 %s 时，只提供可用动作', async (phase, stage, labels) => {
    const updates = createMockUpdates('available', () => [], vi.fn());
    const state = await updates.getState();
    vi.spyOn(updates, 'getState').mockResolvedValue({
      ...state,
      phase,
      error: stage ? { stage, message: '更新失败' } : null,
    });
    await openSettings({ ...createMockDesktopApi(), updates }, 'general');
    const section = container.querySelector('.update-settings');
    expect(section).not.toBeNull();
    expect(Array.from(section!.querySelectorAll('button'), (node) => node.textContent)).toEqual(
      labels,
    );
    expect(Boolean(section!.querySelector('progress'))).toBe(phase === 'verifying');
  });

  it('macOS 仅在保存成功后切换分屏预设，重新进入设置保留选择并可恢复默认', async () => {
    const api = { ...createMockDesktopApi(), platform: 'darwin' };
    const onSaved = vi.fn();
    await openSettings(api, 'general', onSaved);
    const label = '使用 iTerm2 分屏快捷键';
    expect(input(label).checked).toBe(false);
    expect(container.textContent).toContain('向右拆分 ⌘⇧D，向下拆分 ⌘⇧E');
    vi.spyOn(api.general, 'updateSettings').mockRejectedValueOnce(new Error('disk full'));
    await act(async () => input(label).click());
    expect(input(label).checked).toBe(false);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('未能保存');
    expect(onSaved).not.toHaveBeenCalled();

    await act(async () => input(label).click());
    expect(input(label).checked).toBe(true);
    expect(container.textContent).toContain('向右拆分 ⌘D，向下拆分 ⌘⇧D');
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ shortcutPreset: 'iterm2' }),
      false,
    );
    await act(async () => root.render(null));
    await openSettings(api, 'general', onSaved);
    expect(input(label).checked).toBe(true);
    await act(async () => input(label).click());
    expect(input(label).checked).toBe(false);
    expect(container.textContent).toContain('向右拆分 ⌘⇧D，向下拆分 ⌘⇧E');
    await expect(api.general.getSettings()).resolves.toMatchObject({ shortcutPreset: 'default' });
  });

  it.each(['win32', 'linux'])('%s 不展示 macOS 分屏预设', async (platform) => {
    await openSettings({ ...createMockDesktopApi(), platform }, 'general');
    expect(container.textContent).toContain('终端显示');
    expect(container.textContent).not.toContain('iTerm2');
  });

  it('逐字输入配色时仅保存有效值，保存失败时保留草稿并继续预览已保存的颜色', async () => {
    const api = createMockDesktopApi();
    await openSettings(api, 'appearance');
    await act(async () => input('启用自定义配色').click());
    const save = vi
      .spyOn(api.general, 'updateSettings')
      .mockRejectedValueOnce(new Error('保存失败'));
    const field = input('背景色 输入');
    const preview = container.querySelector('figure');
    const typeColor = async (value: string): Promise<void> => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
          field,
          value,
        );
        field.dispatchEvent(new Event('input', { bubbles: true }));
      });
    };
    await typeColor('#12');
    expect(field.value).toBe('#12');
    expect(save).not.toHaveBeenCalled();
    await typeColor('#123456');
    expect(field.value).toBe('#123456');
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('未能保存');
    expect(preview?.style.background).toBe('rgb(255, 255, 255)');
    await typeColor('#abcdef');
    expect(preview?.style.background).toBe('rgb(171, 205, 239)');
    expect(input('背景色 选择器').value).toBe('#abcdef');
  });

  it('自定义配色关闭时 ANSI 输入、色块和预览都回到内置色，重新开启后恢复原值', async () => {
    const api = createMockDesktopApi();
    await api.general.updateSettings({
      themeMode: 'light',
      customTheme: {
        enabled: true,
        background: '#ffffff',
        foreground: '#09090b',
        accent: '#09090b',
        terminalText: { ...SCHEME_ANSI_PALETTES.light, red: '#129abc' },
      },
    });
    await openSettings(api, 'appearance');
    const toggle = input('启用自定义配色');
    const red = input('终端文字 红 输入');
    const swatch = input('终端文字 红 选择器');
    const preview = container.querySelector<HTMLElement>(
      '.theme-preview-swatches span:nth-child(2)',
    );
    expect(red.value).toBe('#129abc');
    await act(async () => toggle.click());
    expect(red.disabled).toBe(true);
    expect(preview?.style.background).toBe('rgb(220, 38, 38)');
    expect(red.value).toBe('#dc2626');
    expect(swatch.value).toBe('#dc2626');
    await act(async () => toggle.click());
    expect(red.value).toBe('#129abc');
    expect(swatch.value).toBe('#129abc');
    expect(preview?.style.background).toBe('rgb(18, 154, 188)');
  });
});
