// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from './app.js';
import { createMockDesktopApi } from './mock-api.js';

// App 级特征测试只验证编排行为；TerminalView 由 E2E 覆盖真实 xterm，这里用桩暴露传入的搜索与历史参数。
vi.mock('./terminal/terminal-view.js', async () => {
  const { createElement, useEffect, useRef } = await import('react');
  interface MockTerminalViewProps {
    active: boolean;
    focusSignal?: number;
    appearance: { fontSize: number; scrollback: number };
    initialEvents: readonly unknown[];
    searchCommand?: { id: number; direction: 'next' | 'prev' } | undefined;
    searchQuery: string;
    session: { id: string };
  }
  return {
    TerminalView: ({
      active,
      focusSignal,
      appearance,
      initialEvents,
      searchCommand,
      searchQuery,
      session,
    }: MockTerminalViewProps) => {
      const ref = useRef<HTMLDivElement>(null);
      useEffect(() => {
        if (active && (focusSignal ?? 0) > 0) ref.current?.focus({ preventScroll: true });
      }, [active, focusSignal]);
      return createElement('div', {
        'data-testid': 'terminal-view',
        'data-active': String(active),
        'data-font-size': String(appearance.fontSize),
        'data-scrollback': String(appearance.scrollback),
        'data-initial-events': String(initialEvents.length),
        'data-search-command': searchCommand?.direction ?? '',
        'data-search-query': searchQuery,
        'data-session-id': session.id,
        ref,
        tabIndex: -1,
      });
    },
  };
});

class ResizeObserverStub {
  observe(): void {
    // jsdom 无布局，无需实现。
  }

  unobserve(): void {
    // jsdom 无布局，无需实现。
  }

  disconnect(): void {
    // jsdom 无布局，无需实现。
  }
}

let root: Root | undefined;
let container: HTMLDivElement;

function query<T extends HTMLElement>(selector: string): T | null {
  return container.querySelector<T>(selector);
}

function queryAll<T extends HTMLElement>(selector: string): T[] {
  return [...container.querySelectorAll<T>(selector)];
}

async function flush(): Promise<void> {
  await act(async () => undefined);
}

async function press(key: string, modifiers: KeyboardEventInit = {}): Promise<void> {
  await act(async () => {
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...modifiers,
      }),
    );
  });
}

async function click(element: Element | null): Promise<void> {
  if (element === null) throw new Error('目标元素不存在');
  await act(async () => {
    (element as HTMLElement).click();
  });
}

async function typeInto(input: HTMLInputElement, value: string): Promise<void> {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (setter === undefined) throw new Error('无法设置输入框值');
  await act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function tabs(): HTMLElement[] {
  return queryAll('[role="tab"]');
}

async function pressOn(element: Element, key: string): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
}

async function openPalette(): Promise<HTMLInputElement> {
  await press('p', { ctrlKey: true, shiftKey: true });
  const palette = query('[aria-label="命令面板"]');
  if (palette === null) throw new Error('命令面板未打开');
  const input = palette.querySelector<HTMLInputElement>('input[role="combobox"]');
  if (input === null) throw new Error('命令面板搜索框不存在');
  return input;
}

async function createSession(): Promise<void> {
  const count = tabs().length;
  await press('t', { ctrlKey: true });
  const form = document.querySelector<HTMLFormElement>('form[aria-label="新建终端会话"]');
  if (form === null) throw new Error('新建会话弹窗未打开');
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  expect(tabs()).toHaveLength(count + 1);
}

async function waitForDebounce(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 350));
  });
}

function activeTerminal(): HTMLElement | null {
  return query('[data-testid="terminal-view"][data-active="true"]');
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
  Element.prototype.scrollIntoView = vi.fn();
  window.synapseTerm = createMockDesktopApi();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(<App />);
  });
  await flush();
});

afterEach(async () => {
  if (root !== undefined) {
    await act(async () => {
      root?.unmount();
    });
    root = undefined;
  }
  delete window.synapseTerm;
  container.remove();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('App 特征基线', () => {
  it('初始加载渲染品牌、空状态与设置入口', () => {
    expect(container.textContent).toContain('Synapse Term');
    expect(container.textContent).toContain('暂无终端会话');
    expect(query('button[aria-label="设置"]')).not.toBeNull();
    expect(queryAll('[role="tab"]')).toHaveLength(0);
    expect(query('[data-testid="settings-workspace"]')).toBeNull();
  });

  it('Ctrl+T 创建 Session 后自动激活并挂载终端', async () => {
    await createSession();
    const [tab] = tabs();
    expect(tab?.getAttribute('aria-selected')).toBe('true');
    const terminal = query('[data-testid="terminal-view"]');
    expect(terminal).not.toBeNull();
    expect(terminal?.getAttribute('data-active')).toBe('true');
    expect(terminal?.getAttribute('data-initial-events')).toBe('1');
  });

  it('切换 Session 更新活动标签与终端激活状态', async () => {
    await createSession();
    await createSession();
    const [first, second] = tabs();
    expect(second?.getAttribute('aria-selected')).toBe('true');
    expect(first?.getAttribute('aria-selected')).toBe('false');

    const activeBefore = query('[data-testid="terminal-view"][data-active="true"]')?.getAttribute(
      'data-session-id',
    );
    await click(first ?? null);
    expect(first?.getAttribute('aria-selected')).toBe('true');
    expect(second?.getAttribute('aria-selected')).toBe('false');
    const activeTerminals = queryAll('[data-testid="terminal-view"][data-active="true"]');
    expect(activeTerminals).toHaveLength(1);
    expect(activeTerminals[0]?.getAttribute('data-session-id')).not.toBe(activeBefore);
  });

  it('关闭 Session 需要确认并移除标签', async () => {
    await createSession();
    await createSession();
    const firstTab = tabs()[0];
    const closeButton =
      firstTab?.closest('.session-tab')?.querySelector('.session-tab-close') ?? null;
    await click(closeButton);
    const dialog = document.querySelector('[role="alertdialog"]');
    expect(dialog?.textContent).toContain('关闭终端会话');
    const confirm = [...(dialog?.querySelectorAll('button') ?? [])].find((button) =>
      button.textContent?.includes('关闭终端'),
    );
    await click(confirm ?? null);
    expect(tabs()).toHaveLength(1);
  });

  it('审批到达显示卡片，裁决后关闭；审批关闭事件也按请求清除卡片', async () => {
    await createSession();
    await act(async () => {
      window.__synapseMockMcpApproval?.('deploy-production.sh');
    });
    const card = query('[aria-label="MCP 审批"]');
    expect(card).not.toBeNull();
    expect(card?.textContent).toContain('deploy-production.sh');
    await click(card?.querySelector('[data-decision="allow_once"]') ?? null);
    expect(query('[aria-label="MCP 审批"]')).toBeNull();

    await act(async () => {
      window.__synapseMockMcpApproval?.('rm -rf build');
    });
    expect(query('[aria-label="MCP 审批"]')).not.toBeNull();
    await act(async () => {
      window.__synapseMockMcpTimeout?.();
    });
    expect(query('[aria-label="MCP 审批"]')).toBeNull();
  });

  it('Ctrl+F 打开搜索，输入驱动终端查询，Enter 触发下一步，Escape 关闭', async () => {
    await createSession();
    await press('f', { ctrlKey: true });
    const search = query('[role="search"]');
    expect(search).not.toBeNull();
    const input = search?.querySelector<HTMLInputElement>('input') ?? null;
    expect(input?.getAttribute('aria-label')).toBe('搜索终端输出');

    await typeInto(input as HTMLInputElement, 'build');
    const terminal = query('[data-testid="terminal-view"]');
    expect(terminal?.getAttribute('data-search-query')).toBe('build');

    await act(async () => {
      input?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
      );
    });
    expect(terminal?.getAttribute('data-search-command')).toBe('next');

    await press('Escape');
    expect(query('[role="search"]')).toBeNull();
  });

  it('Ctrl+W 请求关闭当前 Session 且可取消', async () => {
    await createSession();
    await press('w', { ctrlKey: true });
    const dialog = document.querySelector('[role="alertdialog"]');
    expect(dialog?.textContent).toContain('关闭终端会话');
    const cancel = [...(dialog?.querySelectorAll('button') ?? [])].find(
      (button) => button.textContent?.trim() === '取消',
    );
    await click(cancel ?? null);
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(tabs()).toHaveLength(1);
  });

  it('Ctrl+, 在工作区与设置视图之间往返', async () => {
    await press(',', { ctrlKey: true });
    expect(query('[data-testid="settings-workspace"]')).not.toBeNull();
    await press(',', { ctrlKey: true });
    expect(query('[data-testid="settings-workspace"]')).toBeNull();
    expect(container.textContent).toContain('暂无终端会话');
  });

  it('重复审批按请求 ID 交接，不丢失后到达的卡片', async () => {
    await createSession();
    await act(async () => {
      window.__synapseMockMcpApproval?.('first-command.sh');
    });
    expect(query('[aria-label="MCP 审批"]')?.textContent).toContain('first-command.sh');
    await act(async () => {
      window.__synapseMockMcpApproval?.('second-command.sh');
    });
    expect(query('[aria-label="MCP 审批"]')?.textContent).toContain('second-command.sh');
    await act(async () => {
      window.__synapseMockMcpTimeout?.();
    });
    expect(query('[aria-label="MCP 审批"]')).toBeNull();
  });

  it('Ctrl+Shift+P 打开命令面板，Escape 关闭并归还终端焦点', async () => {
    await createSession();
    const terminal = query('[data-testid="terminal-view"][data-active="true"]');
    expect(document.activeElement).toBe(terminal);

    const input = await openPalette();
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute('aria-expanded')).toBe('true');

    await press('p', { ctrlKey: true, shiftKey: true });
    expect(query('[aria-label="命令面板"]')).toBeNull();

    await openPalette();
    await press('Escape');
    expect(query('[aria-label="命令面板"]')).toBeNull();
    expect(document.activeElement).toBe(terminal);
  });

  it('命令面板执行新建会话并先关闭自身', async () => {
    const input = await openPalette();
    await typeInto(input, '新建');
    expect(query('[role="option"]')?.textContent).toContain('新建会话');

    await pressOn(input, 'Enter');
    expect(query('[aria-label="命令面板"]')).toBeNull();
    expect(document.querySelector('form[aria-label="新建终端会话"]')).not.toBeNull();
  });

  it('命令面板执行搜索终端', async () => {
    await createSession();
    const input = await openPalette();
    await typeInto(input, '搜索终端');
    await pressOn(input, 'Enter');

    expect(query('[aria-label="命令面板"]')).toBeNull();
    const search = query('[role="search"]');
    expect(search).not.toBeNull();
    expect(search?.querySelector('input')?.getAttribute('aria-label')).toBe('搜索终端输出');
  });

  it('命令面板在空工作区禁用依赖 Session 的命令', async () => {
    const input = await openPalette();
    await typeInto(input, '关闭当前');
    const disabled = query('[role="option"]');
    expect(disabled?.getAttribute('aria-disabled')).toBe('true');
    expect(disabled?.textContent).toContain('当前没有活动 Session');

    await pressOn(input, 'Enter');
    expect(query('[role="alertdialog"]')).toBeNull();
    expect(query('[aria-label="命令面板"]')).not.toBeNull();

    await typeInto(input, '新建');
    expect(query('[role="option"]')?.getAttribute('aria-disabled')).toBe('false');
    await pressOn(input, 'Enter');
    expect(document.querySelector('form[aria-label="新建终端会话"]')).not.toBeNull();
  });

  it('命令面板键盘事件不写入 PTY', async () => {
    await createSession();
    const api = window.synapseTerm;
    if (api === undefined) throw new Error('缺少测试用桌面 API');
    const write = vi.spyOn(api.terminal, 'write');
    const input = await openPalette();
    await typeInto(input, '新建');
    await pressOn(input, 'ArrowDown');
    await pressOn(input, 'ArrowUp');
    await press('Escape');
    expect(write).not.toHaveBeenCalled();
  });

  it('设置页可通过命令面板返回工作区', async () => {
    await press(',', { ctrlKey: true });
    expect(query('[data-testid="settings-workspace"]')).not.toBeNull();

    const input = await openPalette();
    await typeInto(input, '返回工作区');
    await pressOn(input, 'Enter');

    expect(query('[data-testid="settings-workspace"]')).toBeNull();
    expect(container.textContent).toContain('暂无终端会话');
  });

  it('启动时读取并应用已保存的终端外观', async () => {
    const api = window.synapseTerm;
    if (api === undefined) throw new Error('Mock API 未初始化');
    await act(async () => {
      await api.general.updateSettings({
        terminalAppearance: {
          fontSize: 18,
          fontFamily: 'system-mono',
          cursorStyle: 'bar',
          scrollback: 20_000,
        },
      });
    });

    await act(async () => {
      root?.unmount();
    });
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    await flush();
    await createSession();

    const terminal = activeTerminal();
    expect(terminal?.getAttribute('data-font-size')).toBe('18');
    expect(terminal?.getAttribute('data-scrollback')).toBe('20000');
  });

  it('设置界面修改字号后立即应用到已打开终端', async () => {
    await createSession();
    await press(',', { ctrlKey: true });
    expect(query('[data-testid="settings-workspace"]')).not.toBeNull();
    await flush();

    const fontSizeInput = document.querySelector<HTMLInputElement>('input[aria-label="终端字号"]');
    if (fontSizeInput === null) throw new Error('未找到终端字号输入框');
    await typeInto(fontSizeInput, '18');
    await flush();

    await press(',', { ctrlKey: true });
    expect(query('[data-testid="settings-workspace"]')).toBeNull();
    expect(activeTerminal()?.getAttribute('data-font-size')).toBe('18');
  });

  it('缩放快捷键去抖后通过 preload API 只保存最终字号', async () => {
    await createSession();
    const api = window.synapseTerm;
    if (api === undefined) throw new Error('Mock API 未初始化');
    const updateSpy = vi.spyOn(api.general, 'updateSettings');

    await press('=', { ctrlKey: true });
    await press('=', { ctrlKey: true });
    await press('=', { ctrlKey: true });

    expect(activeTerminal()?.getAttribute('data-font-size')).toBe('17');
    expect(updateSpy).not.toHaveBeenCalled();

    await waitForDebounce();

    expect(updateSpy).toHaveBeenCalledTimes(1);
    expect(updateSpy.mock.calls[0]?.[0]).toEqual({
      terminalAppearance: {
        fontSize: 17,
        fontFamily: 'jetbrains-mono',
        cursorStyle: 'block',
        scrollback: 10_000,
      },
    });
    expect((await api.general.getSettings()).terminalAppearance.fontSize).toBe(17);
  });

  it('缩放遵守 10–26 边界，Ctrl+0 重置为 14 并持久化', async () => {
    await createSession();
    const api = window.synapseTerm;
    if (api === undefined) throw new Error('Mock API 未初始化');
    const updateSpy = vi.spyOn(api.general, 'updateSettings');

    for (let index = 0; index < 20; index += 1) {
      await press('-', { ctrlKey: true });
    }
    expect(activeTerminal()?.getAttribute('data-font-size')).toBe('10');
    await waitForDebounce();
    expect((await api.general.getSettings()).terminalAppearance.fontSize).toBe(10);

    for (let index = 0; index < 20; index += 1) {
      await press('=', { ctrlKey: true });
    }
    expect(activeTerminal()?.getAttribute('data-font-size')).toBe('26');
    await waitForDebounce();
    expect((await api.general.getSettings()).terminalAppearance.fontSize).toBe(26);

    updateSpy.mockClear();
    await press('0', { ctrlKey: true });
    expect(activeTerminal()?.getAttribute('data-font-size')).toBe('14');
    await waitForDebounce();
    expect(updateSpy).toHaveBeenCalledTimes(1);
    expect((await api.general.getSettings()).terminalAppearance.fontSize).toBe(14);
  });
});
