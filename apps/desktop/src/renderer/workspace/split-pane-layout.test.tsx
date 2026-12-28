// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { McpExecutionEvent, SessionSummary } from '../../preload/preload-api.js';
import { DEFAULT_TERMINAL_APPEARANCE } from '../../shared/contracts.js';
import { createMockDesktopApi } from '../mock-api.js';
import { createPaneLeaf, type LayoutNode, type PaneDirection } from './layout/pane-tree.js';
import { SplitPaneLayout } from './split-pane-layout.js';
import type { ViewMode } from './types.js';

vi.mock('./terminal-pane.js', async () => {
  const { createElement } = await import('react');
  interface MockTerminalPaneProps {
    fitSignal: number;
    isFocused: boolean;
    session: { id: string } | undefined;
  }
  return {
    TerminalPane: ({ fitSignal, isFocused, session }: MockTerminalPaneProps) =>
      createElement('div', {
        'data-testid': 'terminal-pane',
        'data-session-id': session?.id ?? '',
        'data-focused': String(isFocused),
        'data-fit-signal': String(fitSignal),
      }),
  };
});

type SplitPaneLayoutProps = Parameters<typeof SplitPaneLayout>[0];

const sessionOne: SessionSummary = {
  id: 'session-1',
  title: '终端 1',
  terminalType: 'Zsh',
  pty: 'running',
};

const sessionTwo: SessionSummary = {
  id: 'session-2',
  title: '终端 2',
  terminalType: 'Zsh',
  pty: 'running',
};

function pane(paneId: string, sessionId?: string) {
  return createPaneLeaf(paneId, sessionId);
}

function row(first: LayoutNode, second: LayoutNode, ratio = 0.5): LayoutNode {
  return { type: 'split', direction: 'row', ratio, first, second };
}

function column(first: LayoutNode, second: LayoutNode, ratio = 0.5): LayoutNode {
  return { type: 'split', direction: 'column', ratio, first, second };
}

let root: Root | undefined;
let container: HTMLDivElement;

function query<T extends HTMLElement>(selector: string): T | null {
  return container.querySelector<T>(selector);
}

function queryAll<T extends HTMLElement>(selector: string): T[] {
  return [...container.querySelectorAll<T>(selector)];
}

async function renderLayout(
  layout: LayoutNode,
  overrides: Partial<SplitPaneLayoutProps> = {},
): Promise<SplitPaneLayoutProps> {
  const props: SplitPaneLayoutProps = {
    api: createMockDesktopApi(),
    appearance: DEFAULT_TERMINAL_APPEARANCE,
    busy: false,
    executions: new Map<string, McpExecutionEvent>(),
    focusSignal: 0,
    focusedPaneId: 'pane-1',
    isSearchOpen: false,
    layout,
    onClosePane: vi.fn(),
    onCloseSession: vi.fn(),
    onFocusPane: vi.fn(),
    onOpenNewSession: vi.fn(),
    onRestartSession: vi.fn(async () => undefined),
    onSearchClose: vi.fn(),
    onSearchQueryChange: vi.fn(),
    onSearchResults: vi.fn(),
    onSearchStep: vi.fn(),
    onSplitPane: vi.fn<(direction: PaneDirection) => void>(),
    onSplitRatioChange: vi.fn(),
    outputHistoryRef: { current: new Map() },
    searchCommand: undefined,
    searchInputRef: { current: null },
    searchQuery: '',
    searchResults: { resultIndex: -1, resultCount: 0 },
    sessions: [sessionOne, sessionTwo],
    themeState: undefined,
    view: 'workspace' as ViewMode,
    ...overrides,
  };
  await act(async () => {
    root?.render(<SplitPaneLayout {...props} />);
  });
  return props;
}

async function dispatchPointer(
  element: Element,
  type: string,
  init: MouseEventInit = {},
): Promise<void> {
  await act(async () => {
    element.dispatchEvent(
      new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...init }),
    );
  });
}

async function click(element: Element | null): Promise<void> {
  if (element === null) throw new Error('目标元素不存在');
  await act(async () => {
    (element as HTMLElement).click();
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback): number => {
    callback(0);
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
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
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('SplitPaneLayout', () => {
  it('按叶子渲染两个窗格，每个窗格显示自己的 Session 与焦点状态', async () => {
    await renderLayout(row(pane('pane-1', 'session-1'), pane('pane-2', 'session-2')));

    const panes = queryAll('[data-pane-id]');
    expect(panes).toHaveLength(2);
    expect(panes[0]?.dataset.paneId).toBe('pane-1');
    expect(panes[0]?.dataset.sessionId).toBe('session-1');
    expect(panes[0]?.dataset.focused).toBe('true');
    expect(panes[1]?.dataset.sessionId).toBe('session-2');
    expect(panes[1]?.dataset.focused).toBe('false');

    const terminals = queryAll('[data-testid="terminal-pane"]');
    expect(terminals).toHaveLength(2);
    expect(terminals[0]?.dataset.sessionId).toBe('session-1');
    expect(terminals[0]?.dataset.focused).toBe('true');
    expect(terminals[1]?.dataset.focused).toBe('false');
  });

  it('点击非焦点窗格请求切换焦点', async () => {
    const props = await renderLayout(row(pane('pane-1', 'session-1'), pane('pane-2', 'session-2')));
    const panes = queryAll('[data-pane-id]');

    await dispatchPointer(panes[1] as Element, 'pointerdown');

    expect(props.onFocusPane).toHaveBeenCalledWith('pane-2', { focusTerminal: true });
  });

  it('非左键使另一终端实际获焦时更新窗格，不重新请求终端焦点', async () => {
    const props = await renderLayout(row(pane('pane-1', 'session-1'), pane('pane-2', 'session-2')));
    const right = query<HTMLElement>('[data-pane-id="pane-2"]');
    if (!right) throw new Error('缺少右窗格');
    const input = document.createElement('textarea');
    input.className = 'xterm-helper-textarea';
    right.appendChild(input);
    await dispatchPointer(right, 'pointerdown', { button: 2 });
    expect(props.onFocusPane).not.toHaveBeenCalled();
    await act(async () => input.focus());
    expect(props.onFocusPane).toHaveBeenCalledWith('pane-2', { focusTerminal: false });
    expect(document.activeElement).toBe(input);
  });

  it('方向键切到空窗格后可从键盘收起，不终止任何 Session', async () => {
    const layout = row(pane('pane-1', 'session-1'), pane('pane-2'));
    await renderLayout(layout);
    const input = document.createElement('textarea');
    query('[data-pane-id="pane-1"]')?.appendChild(input);
    input.focus();
    const props = await renderLayout(layout, { focusSignal: 1, focusedPaneId: 'pane-2' });
    const collapse = query('[aria-label="收起空窗格"]');
    expect(collapse).not.toBeNull();
    expect(document.activeElement).toBe(collapse);
    await click(collapse);
    expect(props.onClosePane).toHaveBeenCalledWith('pane-2');
    expect(props.onCloseSession).not.toHaveBeenCalled();
    await renderLayout(pane('pane-1'));
    expect(query('[aria-label="收起空窗格"]')).toBeNull();
  });

  it('初选时不会重放列表返回前的聚焦请求', async () => {
    const empty = pane('pane-1');
    await renderLayout(empty, { sessions: [], focusSignal: 1 });
    const button = document.body.appendChild(document.createElement('button'));
    button.focus();
    await renderLayout(empty, { focusSignal: 1 });
    expect(document.activeElement).toBe(button);
  });

  it('焦点窗格工具栏提供拆分与关闭动作，非焦点窗格不显示工具栏', async () => {
    const props = await renderLayout(row(pane('pane-1', 'session-1'), pane('pane-2', 'session-2')));
    const panes = queryAll('[data-pane-id]');

    expect(panes[0]?.querySelectorAll('.pane-toolbar-button')).toHaveLength(3);
    expect(panes[1]?.querySelectorAll('.pane-toolbar-button')).toHaveLength(0);

    const buttons = [
      ...(panes[0]?.querySelectorAll<HTMLButtonElement>('.pane-toolbar-button') ?? []),
    ];
    await dispatchPointer(buttons[0] as Element, 'pointerdown');
    expect(props.onFocusPane).toHaveBeenLastCalledWith('pane-1', { focusTerminal: false });

    await click(buttons[0] ?? null);
    await click(buttons[1] ?? null);
    await click(buttons[2] ?? null);

    expect(props.onSplitPane).toHaveBeenNthCalledWith(1, 'row');
    expect(props.onSplitPane).toHaveBeenNthCalledWith(2, 'column');
    expect(props.onClosePane).toHaveBeenCalledWith('pane-1');
  });

  it('macOS 窗格快捷键提示随预设切换，其他平台保留默认键位', async () => {
    const layout = pane('pane-1', 'session-1');
    const titles = () =>
      queryAll('.pane-toolbar-button')
        .slice(0, 2)
        .map((item) => item.title);
    await renderLayout(layout, { isMac: true, shortcutPreset: 'iterm2' });
    expect(titles()).toEqual(['向右拆分窗格 (⌘D)', '向下拆分窗格 (⌘⇧D)']);
    await renderLayout(layout, { isMac: true });
    expect(titles()).toEqual(['向右拆分窗格 (⌘⇧D)', '向下拆分窗格 (⌘⇧E)']);
    await renderLayout(layout, { isMac: false, shortcutPreset: 'iterm2' });
    expect(titles()).toEqual(['向右拆分窗格 (Ctrl+Shift+D)', '向下拆分窗格 (Ctrl+Shift+E)']);
  });

  it('嵌套布局渲染三个窗格与两个方向正确的分隔条', async () => {
    await renderLayout(
      row(pane('pane-1', 'session-1'), column(pane('pane-2'), pane('pane-3'), 0.4)),
    );

    expect(queryAll('[data-pane-id]')).toHaveLength(3);
    const separators = queryAll('[role="separator"]');
    expect(separators).toHaveLength(2);
    expect(separators[0]?.getAttribute('aria-orientation')).toBe('vertical');
    expect(separators[1]?.getAttribute('aria-orientation')).toBe('horizontal');
    expect(separators[0]?.getAttribute('aria-valuenow')).toBe('50');
    expect(separators[1]?.getAttribute('aria-valuenow')).toBe('40');
  });

  it('分隔条可聚焦、暴露 separator 语义，并支持方向键调整比例', async () => {
    const props = await renderLayout(row(pane('pane-1', 'session-1'), pane('pane-2')));

    const separator = query<HTMLElement>('[role="separator"]');
    expect(separator).not.toBeNull();
    expect(separator?.tabIndex).toBe(0);
    expect(separator?.getAttribute('aria-valuemin')).toBe('20');
    expect(separator?.getAttribute('aria-valuemax')).toBe('80');

    separator?.focus();
    await act(async () => {
      separator?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
      );
    });
    expect(props.onSplitRatioChange).toHaveBeenLastCalledWith([], 0.55);

    await act(async () => {
      separator?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }),
      );
    });
    expect(props.onSplitRatioChange).toHaveBeenLastCalledWith([], 0.45);
  });

  it('拖动分隔条更新比例并限制在最小/最大范围内，释放后触发终端适配', async () => {
    const props = await renderLayout(row(pane('pane-1', 'session-1'), pane('pane-2')));

    const split = query<HTMLElement>('.split-pane-split');
    const separator = query<HTMLElement>('[role="separator"]');
    if (split === null || separator === null) throw new Error('缺少分隔条');
    vi.spyOn(split, 'getBoundingClientRect').mockReturnValue({
      bottom: 300,
      height: 300,
      left: 0,
      right: 1008,
      top: 0,
      width: 1008,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    await dispatchPointer(separator, 'pointerdown', { clientX: 200 });
    await dispatchPointer(separator, 'pointermove', { clientX: 400 });
    expect(props.onSplitRatioChange).toHaveBeenLastCalledWith([], 0.7);

    await dispatchPointer(separator, 'pointermove', { clientX: 1_000 });
    expect(props.onSplitRatioChange).toHaveBeenLastCalledWith([], 0.8);

    await dispatchPointer(separator, 'pointerup', { clientX: 1_000 });
    expect(query('[data-testid="terminal-pane"]')?.dataset.fitSignal).toBe('1');
  });

  it('同帧只更新最后一次拖动，松手前提交尚未渲染的位置', async () => {
    const props = await renderLayout(row(pane('pane-1', 'session-1'), pane('pane-2')));
    const split = query<HTMLElement>('.split-pane-split')!;
    const handle = query<HTMLElement>('[role="separator"]')!;
    vi.spyOn(split, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1008, 500));
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => frames.push(fn));
    await dispatchPointer(handle, 'pointerdown', { clientX: 200 });
    for (const clientX of [230, 260, 300])
      await dispatchPointer(handle, 'pointermove', { clientX });
    expect(props.onSplitRatioChange).not.toHaveBeenCalled();
    expect(frames).toHaveLength(1);
    await act(async () => frames.shift()?.(0));
    expect(props.onSplitRatioChange).toHaveBeenCalledExactlyOnceWith([], 0.6);
    await dispatchPointer(handle, 'pointermove', { clientX: 400 });
    await dispatchPointer(handle, 'pointerup', { clientX: 400 });
    expect(props.onSplitRatioChange).toHaveBeenLastCalledWith([], 0.7);
  });

  it('窄窗的拖动与键盘调整共用可操作的像素范围', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 348, 520),
    );
    const props = await renderLayout(row(pane('pane-1', 'session-1'), pane('pane-2'), 0.8));
    const divider = query<HTMLElement>('[role="separator"]');
    if (!divider) throw new Error('缺少分隔条');
    expect(divider.getAttribute('aria-valuemin')).toBe('42');
    expect(divider.getAttribute('aria-valuemax')).toBe('58');
    expect(divider.getAttribute('aria-valuenow')).toBe('58');
    await dispatchPointer(divider, 'pointerdown', { clientX: 200 });
    await dispatchPointer(divider, 'pointermove', { clientX: 1000 });
    await dispatchPointer(divider, 'pointerup', { clientX: 1000 });
    expect(props.onSplitRatioChange).toHaveBeenLastCalledWith([], 196 / 340);
    await act(async () => {
      divider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    });
    expect(props.onSplitRatioChange).toHaveBeenLastCalledWith([], 196 / 340 - 0.05);
  });

  it('缩窗后立刻拖动分隔条，以按下时实测宽度限制拖动', async () => {
    const props = await renderLayout(row(pane('pane-1', 'session-1'), pane('pane-2')));
    const divider = query('[role="separator"]');
    const split = divider?.parentElement;
    if (!divider || !split) throw new Error('缺少分隔条');
    vi.spyOn(split, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 348, 520));
    await dispatchPointer(divider, 'pointerdown', { clientX: 174 });
    await dispatchPointer(divider, 'pointermove', { clientX: 0 });
    expect(props.onSplitRatioChange).toHaveBeenLastCalledWith([], 144 / 340);
  });

  it('窗口小于嵌套布局下限时，保留整棵树的可滚动尺寸和实际分隔范围', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 348, 500),
    );
    await renderLayout(
      row(pane('pane-1'), row(pane('pane-2'), column(pane('pane-3'), pane('pane-4')))),
    );
    const tree = query<HTMLElement>('[role="tabpanel"]')?.firstElementChild;
    expect(tree).toHaveProperty('style.minWidth', '448px');
    expect(tree).toHaveProperty('style.minHeight', '368px');
    const [root] = queryAll('[role="separator"]');
    expect(root?.getAttribute('aria-valuemin')).toBe('33');
    expect(root?.getAttribute('aria-valuemax')).toBe('33');
    expect(root?.getAttribute('aria-valuenow')).toBe('33');
  });

  it('上下拆分使用水平分隔条与垂直方向键', async () => {
    const props = await renderLayout(column(pane('pane-1', 'session-1'), pane('pane-2')));
    const separator = query<HTMLElement>('[role="separator"]');
    if (separator === null) throw new Error('缺少分隔条');
    expect(separator.getAttribute('aria-orientation')).toBe('horizontal');

    separator.focus();
    await act(async () => {
      separator.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
    });
    expect(props.onSplitRatioChange).toHaveBeenLastCalledWith([], 0.55);
  });
});
