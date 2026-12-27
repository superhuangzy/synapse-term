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
