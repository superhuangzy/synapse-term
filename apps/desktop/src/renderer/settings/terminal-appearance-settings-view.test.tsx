// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_TERMINAL_APPEARANCE, type GeneralSettings } from '../../shared/contracts.js';
import { createMockDesktopApi } from '../mock-api.js';
import { SettingsWorkspace } from './settings-workspace.js';
import { TerminalAppearanceSettingsView } from './terminal-appearance-settings-view.js';

const generalSettings: GeneralSettings = {
  hideCompletionProbeEcho: true,
  themeMode: 'system',
  customTheme: {
    enabled: false,
    background: '#09090b',
    foreground: '#fafafa',
    accent: '#fafafa',
  },
  terminalAppearance: DEFAULT_TERMINAL_APPEARANCE,
};

let root: Root | undefined;
let container: HTMLDivElement;

async function flush(): Promise<void> {
  await act(async () => undefined);
}

function inputByLabel(label: string): HTMLInputElement {
  const input = container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
  if (input === null) throw new Error(`未找到输入框：${label}`);
  return input;
}

async function setInputValue(input: HTMLInputElement, value: string): Promise<void> {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (setter === undefined) throw new Error('无法设置输入框值');
  await act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  if (root !== undefined) {
    await act(async () => {
      root?.unmount();
    });
    root = undefined;
  }
  container.remove();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('TerminalAppearanceSettingsView', () => {
  it('展示字号、字体、光标与 scrollback 的范围和生效提示', () => {
    const markup = renderToStaticMarkup(
      <TerminalAppearanceSettingsView busy={false} onChange={vi.fn()} settings={generalSettings} />,
    );

    expect(markup).toContain('终端外观');
    expect(markup).toContain('字号');
    expect(markup).toContain('字体');
    expect(markup).toContain('光标样式');
    expect(markup).toContain('Scrollback 上限');
    expect(markup).toContain('范围 10–26');
    expect(markup).toContain('仅对新建终端生效');
    expect(markup).toContain('JetBrains Mono（内置）');
    expect(markup).toContain('系统等宽字体');
  });

  it('修改字号、字体、光标与 scrollback 时提交完整外观', async () => {
    const onChange = vi.fn();
    await act(async () => {
      root?.render(
        <TerminalAppearanceSettingsView
          busy={false}
          onChange={onChange}
          settings={generalSettings}
        />,
      );
    });

    await setInputValue(inputByLabel('终端字号'), '18');
    expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_TERMINAL_APPEARANCE, fontSize: 18 });

    await setInputValue(inputByLabel('Scrollback 上限'), '20000');
    expect(onChange).toHaveBeenLastCalledWith({
      ...DEFAULT_TERMINAL_APPEARANCE,
      fontSize: 18,
      scrollback: 20_000,
    });

    const fontSelect = container.querySelector<HTMLSelectElement>('select[aria-label="终端字体"]');
    if (fontSelect === null) throw new Error('未找到字体选择器');
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      setter?.call(fontSelect, 'system-mono');
      fontSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onChange).toHaveBeenLastCalledWith({
      ...DEFAULT_TERMINAL_APPEARANCE,
      fontSize: 18,
      fontFamily: 'system-mono',
      scrollback: 20_000,
    });

    const cursorSelect = container.querySelector<HTMLSelectElement>(
      'select[aria-label="光标样式"]',
    );
    if (cursorSelect === null) throw new Error('未找到光标选择器');
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      setter?.call(cursorSelect, 'bar');
      cursorSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onChange).toHaveBeenLastCalledWith({
      ...DEFAULT_TERMINAL_APPEARANCE,
      fontSize: 18,
      fontFamily: 'system-mono',
      cursorStyle: 'bar',
      scrollback: 20_000,
    });
  });

  it('忽略越界输入并保留用户正在编辑的文本', async () => {
    const onChange = vi.fn();
    await act(async () => {
      root?.render(
        <TerminalAppearanceSettingsView
          busy={false}
          onChange={onChange}
          settings={generalSettings}
        />,
      );
    });

    await setInputValue(inputByLabel('终端字号'), '99');
    expect(onChange).not.toHaveBeenCalled();
    expect(inputByLabel('终端字号').value).toBe('99');
  });
});

describe('SettingsWorkspace 终端外观保存', () => {
  it('预览只使用保存成功的外观，失败后保留输入供修正，始终不创建或写入 Session', async () => {
    const api = createMockDesktopApi();
    const create = vi.spyOn(api.sessions, 'create');
    const write = vi.spyOn(api.terminal, 'write');
    await api.general.updateSettings({
      terminalAppearance: {
        ...DEFAULT_TERMINAL_APPEARANCE,
        fontFamily: 'system-mono',
        fontSize: 26,
        cursorStyle: 'bar',
      },
    });
    vi.spyOn(api.general, 'updateSettings').mockRejectedValueOnce(new Error('磁盘不可写'));

    await act(async () => {
      root?.render(
        <SettingsWorkspace
          activeCategory="appearance"
          api={api}
          onBack={vi.fn()}
          onSelectCategory={vi.fn()}
        />,
      );
    });
    await flush();
    await flush();

    const fontSize = inputByLabel('终端字号');
    const sample = container.querySelector<HTMLPreElement>('figure[aria-label="终端配色预览"] pre');
    expect(sample?.style.fontFamily).toContain('Cascadia Mono');
    expect(sample?.style.fontSize).toBe('26px');
    await setInputValue(fontSize, '18');

    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      '未能保存终端外观设置，请重试。',
    );
    expect(inputByLabel('终端字号').value).toBe('18');
    expect(sample?.style.fontSize).toBe('26px');
    await setInputValue(fontSize, '19');
    expect(sample?.style.fontSize).toBe('19px');
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(create).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });
});
