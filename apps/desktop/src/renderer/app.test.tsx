// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from './app.js';
import { createMockDesktopApi } from './mock-api.js';

// 用 DOM 代替 xterm，焦点和查找翻页仍由工作区分派。
vi.mock('./terminal/terminal-view.js', async () => {
  const { createElement, useContext, useLayoutEffect, useRef } = await import('react');
  const { TerminalWorkspaceContext } = await import('./terminal/terminal-workspace.js');
  interface MockTerminalViewProps {
    active: boolean;
    appearance: { fontSize: number; scrollback: number };
    initialEvents: readonly unknown[];
    searchQuery: string;
    session: { id: string };
  }
  return {
    TerminalView: ({
      active,
      appearance,
      initialEvents,
      searchQuery,
      session,
    }: MockTerminalViewProps) => {
      const workspace = useContext(TerminalWorkspaceContext);
      const ref = useRef<HTMLDivElement>(null);
      useLayoutEffect(() => {
        const terminal = ref.current;
        if (!active || !workspace || !terminal) return;
        workspace.active = {
          terminal,
          step(direction) {
            terminal.dataset.searchCommand = direction;
          },
        };
        return () => {
          workspace.active = undefined;
        };
      }, [active, workspace]);
      return createElement('div', {
        'data-testid': 'terminal-view',
        'data-active': String(active),
        'data-font-size': String(appearance.fontSize),
        'data-scrollback': String(appearance.scrollback),
        'data-initial-events': String(initialEvents.length),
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

function paneElements(): HTMLElement[] {
  return queryAll('[data-pane-id]');
}

function paneSessionIds(): string[] {
  return paneElements().map((pane) => pane.dataset.sessionId ?? '');
}

function focusedPane(): HTMLElement | null {
  return query('[data-pane-id][data-focused="true"]');
}

async function pointerDown(element: Element | null): Promise<void> {
  if (element === null) throw new Error('目标元素不存在');
  await act(async () => {
    element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
  });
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
  it('零 Session 关闭总览后聚焦快速新建入口', async () => {
    await press('O', { ctrlKey: true, shiftKey: true });
    const open = queryAll<HTMLButtonElement>('.session-all-footer button').find(
      (button) => button.textContent === '打开会话总览',
    );
    await click(open ?? null);
    const input = query('[aria-label="搜索总览会话"]');
    expect(input).not.toBeNull();
    await pressOn(input!, 'Escape');
    expect(query('[aria-label="会话总览"]')).toBeNull();
    expect(document.activeElement).toBe(query('button[aria-label="快速新建终端会话"]'));
  });

  it('默认关闭总览，从全部会话打开后切换 Session 仍持续显示', async () => {
    await createSession();
    await createSession();
    expect(query('[aria-label="会话总览"]')).toBeNull();
    await press('O', { ctrlKey: true, shiftKey: true });
    const openOverview = queryAll<HTMLButtonElement>('.session-all-footer button').find((button) =>
      button.textContent?.includes('打开会话总览'),
    );
    expect(openOverview).toBeDefined();
    await click(openOverview ?? null);
    const overview = query('[aria-label="会话总览"]');
    expect(overview).not.toBeNull();
    expect(query('[role="dialog"][aria-label="全部会话"]')).toBeNull();
    expect(document.activeElement?.getAttribute('aria-label')).toBe('搜索总览会话');
    const first = (await window.synapseTerm!.sessions.list())[0]!;
    await click(overview?.querySelector('[role="option"]') ?? null);
    expect(query('[aria-label="会话总览"]')).toBe(overview);
    expect(tabs()[0]?.getAttribute('aria-selected')).toBe('true');
    expect(activeTerminal()?.getAttribute('data-session-id')).toBe(first.id);
    expect(document.activeElement).toBe(activeTerminal());
  });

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

  it('Ctrl+F 打开搜索，Enter 翻页，切换会话仅保留查询，Escape 关闭', async () => {
    await createSession();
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

    await click(tabs()[0] ?? null);
    expect(activeTerminal()).not.toBe(terminal);
    expect(activeTerminal()?.dataset.searchQuery).toBe('build');
    expect(activeTerminal()?.dataset.searchCommand).toBeUndefined();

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

  it('旧主题和外观读取不得覆盖新的主题事件和缩放，卸载前提交最终字号', async () => {
    const api = window.synapseTerm!;
    await act(async () => root?.unmount());
    const theme = await api.theme.getState();
    const settings = await api.general.getSettings();
    let release!: () => void;
    const initial = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.spyOn(api.theme, 'getState').mockImplementationOnce(async () => {
      await initial;
      return { ...theme, scheme: 'dark' as const };
    });
    vi.spyOn(api.general, 'getSettings').mockImplementationOnce(async () => {
      await initial;
      return {
        ...settings,
        terminalAppearance: { ...settings.terminalAppearance, scrollback: 20000 },
      };
    });
    root = createRoot(container);
    await act(async () => root?.render(<App />));
    await createSession();
    await act(async () => {
      await api.general.updateSettings({ themeMode: 'light' });
    });
    await press('=', { ctrlKey: true });
    await act(async () => release());
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(activeTerminal()?.getAttribute('data-font-size')).toBe('15');
    expect(activeTerminal()?.getAttribute('data-scrollback')).toBe('20000');
    await act(async () => root?.unmount());
    root = undefined;
    expect((await api.general.getSettings()).terminalAppearance).toMatchObject({
      fontSize: 15,
      scrollback: 20000,
    });
  });

  it('打开通用设置复用工作区的更新订阅和初始读取', async () => {
    await act(async () => root?.unmount());
    const updates = window.synapseTerm!.updates;
    const subscribe = vi.spyOn(updates, 'onChanged');
    const read = vi.spyOn(updates, 'getState');
    root = createRoot(container);
    await act(async () => root?.render(<App />));
    await press(',', { ctrlKey: true });
    await click(queryAll('button').find((item) => item.textContent?.includes('通用')) ?? null);
    expect(query('.update-settings')).not.toBeNull();
    expect(subscribe).toHaveBeenCalledOnce();
    expect(read).toHaveBeenCalledOnce();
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

  it('缩放后立即进入设置和保存失败后重进，预览和字号输入均反映实际终端', async () => {
    await createSession();
    const api = window.synapseTerm!;
    const failure = new Error('保存失败');
    vi.spyOn(api.general, 'updateSettings').mockRejectedValueOnce(failure);
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.useFakeTimers();
    try {
      await press('=', { ctrlKey: true });
      const checkAppearance = async (): Promise<void> => {
        expect(activeTerminal()?.dataset.fontSize).toBe('15');
        await press(',', { ctrlKey: true });
        expect(query('figure[aria-label="终端配色预览"] pre')?.style.fontSize).toBe('15px');
        expect(query<HTMLInputElement>('input[aria-label="终端字号"]')?.value).toBe('15');
        await press(',', { ctrlKey: true });
      };
      await checkAppearance();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(300);
      });
      expect(log).toHaveBeenCalledWith('[terminal-appearance] 保存终端字号失败', failure);
      expect((await api.general.getSettings()).terminalAppearance.fontSize).toBe(14);
      await checkAppearance();
    } finally {
      vi.useRealTimers();
    }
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

describe('工作区分屏布局', () => {
  function rect(left: number, top: number, width: number, height: number): DOMRect {
    return {
      bottom: top + height,
      height,
      left,
      right: left + width,
      top,
      width,
      x: left,
      y: top,
      toJSON: () => ({}),
    } as DOMRect;
  }

  async function split(direction: 'row' | 'column'): Promise<void> {
    await press(direction === 'row' ? 'd' : 'e', { ctrlKey: true, shiftKey: true });
    await flush();
  }

  async function openPaneCloseDialog(): Promise<Element | null> {
    await click(query('[aria-label="关闭窗格"]'));
    return document.querySelector('[role="alertdialog"]');
  }

  async function chooseDialogButton(dialog: Element | null, label: string): Promise<void> {
    const button = [...(dialog?.querySelectorAll('button') ?? [])].find(
      (candidate) => candidate.textContent?.trim() === label,
    );
    await click(button ?? null);
  }

  it('Ctrl+Shift+D 拆分后保留原 Session 并为新窗格创建新 Session', async () => {
    await createSession();
    const originalSessionId = paneSessionIds()[0];
    expect(originalSessionId).toBeTruthy();

    await split('row');

    const sessionIds = paneSessionIds();
    expect(sessionIds).toHaveLength(2);
    expect(sessionIds[0]).toBe(originalSessionId);
    expect(sessionIds[1]).not.toBe(originalSessionId);
    expect(tabs()).toHaveLength(2);
    expect(query('.split-pane-split.is-row')).not.toBeNull();
    expect(queryAll('[data-testid="terminal-view"]')).toHaveLength(2);
    expect(queryAll('[data-testid="terminal-view"][data-active="true"]')).toHaveLength(1);
    expect(focusedPane()?.dataset.paneId).toBe(paneElements()[1]?.dataset.paneId);
  });

  it('拆分创建失败时布局保持不变并显示错误', async () => {
    await createSession();
    const originalSessionId = paneSessionIds()[0];
    const api = window.synapseTerm;
    if (api === undefined) throw new Error('Mock API 未初始化');
    vi.spyOn(api.sessions, 'create').mockRejectedValueOnce(new Error('spawn failed'));

    await split('row');

    expect(paneElements()).toHaveLength(1);
    expect(paneSessionIds()).toEqual([originalSessionId]);
    expect(tabs()).toHaveLength(1);
    expect(query('[role="alertdialog"]')?.textContent).toContain('spawn failed');
  });

  it('点击非焦点窗格切换焦点并把终端输入焦点移到该窗格', async () => {
    await createSession();
    await split('row');
    const panes = paneElements();
    expect(focusedPane()?.dataset.paneId).toBe(panes[1]?.dataset.paneId);

    await pointerDown(panes[0] ?? null);

    expect(focusedPane()?.dataset.paneId).toBe(panes[0]?.dataset.paneId);
    const terminals = queryAll('[data-testid="terminal-view"][data-active="true"]');
    expect(terminals).toHaveLength(1);
    expect(terminals[0]).toBe(panes[0]?.querySelector('[data-testid="terminal-view"]'));
    expect(document.activeElement).toBe(terminals[0]);
  });

  it('Ctrl+Alt+方向键按窗格矩形移动焦点，没有目标方向时保持不变', async () => {
    await createSession();
    await split('row');
    const [left, right] = paneElements();
    if (left === undefined || right === undefined) throw new Error('窗格未渲染');
    vi.spyOn(left, 'getBoundingClientRect').mockReturnValue(rect(0, 0, 400, 300));
    vi.spyOn(right, 'getBoundingClientRect').mockReturnValue(rect(406, 0, 400, 300));

    const selectedAtFocus = vi.fn(() => query('[role="tab"][aria-selected="true"]'));
    left.addEventListener('focusin', selectedAtFocus, { once: true });
    await press('ArrowLeft', { ctrlKey: true, altKey: true });
    expect(focusedPane()?.dataset.paneId).toBe(left.dataset.paneId);
    expect(selectedAtFocus).toHaveReturnedWith(tabs()[0]);

    await press('ArrowLeft', { ctrlKey: true, altKey: true });
    expect(focusedPane()?.dataset.paneId).toBe(left.dataset.paneId);

    await press('ArrowRight', { ctrlKey: true, altKey: true });
    expect(focusedPane()?.dataset.paneId).toBe(right.dataset.paneId);
  });

  it('Ctrl+Shift+E 生成上下布局，垂直方向键移动焦点', async () => {
    await createSession();
    await split('column');
    expect(query('.split-pane-split.is-column')).not.toBeNull();

    const [top, bottom] = paneElements();
    if (top === undefined || bottom === undefined) throw new Error('窗格未渲染');
    vi.spyOn(top, 'getBoundingClientRect').mockReturnValue(rect(0, 0, 400, 300));
    vi.spyOn(bottom, 'getBoundingClientRect').mockReturnValue(rect(0, 306, 400, 300));
    expect(focusedPane()?.dataset.paneId).toBe(bottom.dataset.paneId);

    await press('ArrowUp', { ctrlKey: true, altKey: true });
    expect(focusedPane()?.dataset.paneId).toBe(top.dataset.paneId);

    await press('ArrowDown', { ctrlKey: true, altKey: true });
    expect(focusedPane()?.dataset.paneId).toBe(bottom.dataset.paneId);

    await press('ArrowDown', { ctrlKey: true, altKey: true });
    expect(focusedPane()?.dataset.paneId).toBe(bottom.dataset.paneId);
  });

  it('关闭窗格先确认：取消保持布局，确认后关闭 Session 并折叠布局', async () => {
    await createSession();
    const originalSessionId = paneSessionIds()[0];
    await split('row');
    expect(paneElements()).toHaveLength(2);

    let dialog = await openPaneCloseDialog();
    expect(dialog?.textContent).toContain('关闭终端会话');
    await chooseDialogButton(dialog, '取消');
    expect(paneElements()).toHaveLength(2);
    expect(tabs()).toHaveLength(2);

    dialog = await openPaneCloseDialog();
    await chooseDialogButton(dialog, '关闭终端');
    await flush();

    expect(paneElements()).toHaveLength(1);
    expect(paneSessionIds()).toEqual([originalSessionId]);
    expect(tabs()).toHaveLength(1);
    expect(focusedPane()?.dataset.paneId).toBe(paneElements()[0]?.dataset.paneId);
  });

  it('关闭最后一个窗格回到单窗格空状态', async () => {
    await createSession();
    const dialog = await openPaneCloseDialog();
    await chooseDialogButton(dialog, '关闭终端');
    await flush();

    expect(tabs()).toHaveLength(0);
    expect(paneElements()).toHaveLength(1);
    expect(paneSessionIds()).toEqual(['']);
    expect(container.textContent).toContain('暂无终端会话');
    expect(query('button[aria-label="快速新建终端会话"]')).not.toBeNull();
  });

  it('标签选择已绑定 Session 时聚焦对应窗格', async () => {
    await createSession();
    await split('row');
    const panes = paneElements();
    const [firstSessionId, secondSessionId] = paneSessionIds();
    expect(focusedPane()?.dataset.paneId).toBe(panes[1]?.dataset.paneId);

    await click(tabs()[0] ?? null);

    expect(focusedPane()?.dataset.paneId).toBe(panes[0]?.dataset.paneId);
    expect(activeTerminal()?.dataset.sessionId).toBe(firstSessionId);
    expect(paneSessionIds()[1]).toBe(secondSessionId);
  });

  it('标签选择未绑定 Session 时绑定到焦点窗格且不关闭原 Session', async () => {
    await createSession();
    await split('row');
    const [firstSessionId, secondSessionId] = paneSessionIds();

    // 在焦点窗格（右侧）新建第三个 Session，替换该窗格的绑定。
    await createSession();
    expect(tabs()).toHaveLength(3);
    expect(paneSessionIds()[1]).not.toBe(secondSessionId);
    expect(paneSessionIds()[0]).toBe(firstSessionId);

    // 选择已解除绑定的第二个 Session：绑定到焦点窗格，第三个 Session 保留运行。
    await click(tabs()[1] ?? null);
    expect(paneSessionIds()[1]).toBe(secondSessionId);
    expect(tabs()).toHaveLength(3);
    expect(focusedPane()?.dataset.paneId).toBe(paneElements()[1]?.dataset.paneId);

    // 已绑定的第一个 Session：聚焦它所在的左侧窗格。
    await click(tabs()[0] ?? null);
    expect(focusedPane()?.dataset.paneId).toBe(paneElements()[0]?.dataset.paneId);
    expect(activeTerminal()?.dataset.sessionId).toBe(firstSessionId);
  });
});
