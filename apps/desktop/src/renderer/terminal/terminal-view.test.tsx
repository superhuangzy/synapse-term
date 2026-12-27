// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_TERMINAL_APPEARANCE,
  type SessionSummary,
  type TerminalAppearance,
  type ThemeState,
} from '../../shared/contracts.js';
import { TERMINAL_FONT_STACKS } from './prototype-terminal.js';
import { TerminalView, type TerminalViewApi } from './terminal-view.js';

interface MockTerminalRecord {
  input?: (data: string) => void;
  options: Record<string, unknown>;
  written: string[];
  disposed: boolean;
}

const mocks = vi.hoisted(() => ({
  terminals: [] as MockTerminalRecord[],
  fitCalls: { count: 0 },
  animationFrames: { count: 0 },
}));

vi.mock('@xterm/xterm', () => {
  class MockTerminal {
    options: Record<string, unknown>;
    rows = 24;
    written: string[] = [];
    disposed = false;
    buffer = { active: { getLine: () => undefined } };

    constructor(options: Record<string, unknown> = {}) {
      this.options = { ...options };
      mocks.terminals.push(this);
    }

    loadAddon(): void {
      // 无需加载真实插件。
    }

    open(): void {
      // jsdom 无渲染层。
    }

    attachCustomKeyEventHandler(): void {
      // 快捷键由全局 hook 覆盖，这里不注册。
    }

    registerLinkProvider(): { dispose: () => void } {
      return { dispose: () => undefined };
    }

    write(data: string): void {
      this.written.push(data);
    }

    input?: (data: string) => void;
    onData(listener: (data: string) => void): { dispose: () => void } {
      this.input = listener;
      return { dispose: () => undefined };
    }

    onResize(): { dispose: () => void } {
      return { dispose: () => undefined };
    }

    dispose(): void {
      this.disposed = true;
    }

    focus(): void {
      // jsdom 无焦点管理需求。
    }

    refresh(): void {
      // 主题重绘由真实 xterm 覆盖。
    }
  }

  return { Terminal: MockTerminal };
});

vi.mock('@xterm/addon-fit', () => ({
  FitAddon: class {
    fit(): void {
      mocks.fitCalls.count += 1;
    }
  },
}));

vi.mock('@xterm/addon-search', () => ({
  SearchAddon: class {
    onDidChangeResults(): { dispose: () => void } {
      return { dispose: () => undefined };
    }

    clearDecorations(): void {
      // 不涉及搜索。
    }

    findNext(): void {
      // 不涉及搜索。
    }

    findPrevious(): void {
      // 不涉及搜索。
    }
  },
}));

class ResizeObserverStub {
  observe(): void {
    // jsdom 无布局。
  }

  unobserve(): void {
    // jsdom 无布局。
  }

  disconnect(): void {
    // jsdom 无布局。
  }
}

const session: SessionSummary = {
  id: 'session-1',
  title: '终端 1',
  terminalType: 'Zsh',
  pty: 'running',
};

const themeState: ThemeState = {
  mode: 'system',
  scheme: 'dark',
  customTheme: {
    enabled: false,
    background: '#09090b',
    foreground: '#fafafa',
    accent: '#fafafa',
  },
};

const api: TerminalViewApi = {
  terminal: {
    write: async () => undefined,
    resize: async () => undefined,
    onOutput: () => () => undefined,
  },
};

let root: Root | undefined;
let container: HTMLDivElement;

async function render(appearance: TerminalAppearance, fitSignal = 0): Promise<void> {
  await act(async () => {
    root?.render(
      <TerminalView
        api={api}
        appearance={appearance}
        fitSignal={fitSignal}
        session={session}
        themeState={themeState}
      />,
    );
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback): number => {
    mocks.animationFrames.count += 1;
    callback(0);
    return mocks.animationFrames.count;
  });
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
  mocks.terminals.length = 0;
  mocks.fitCalls.count = 0;
  mocks.animationFrames.count = 0;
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

describe('TerminalView 外观', () => {
  it('使用外观设置创建终端选项', async () => {
    await render({ ...DEFAULT_TERMINAL_APPEARANCE, fontSize: 18, cursorStyle: 'bar' });

    expect(mocks.terminals).toHaveLength(1);
    const terminal = mocks.terminals[0];
    expect(terminal?.options.fontSize).toBe(18);
    expect(terminal?.options.fontFamily).toBe(TERMINAL_FONT_STACKS['jetbrains-mono']);
    expect(terminal?.options.cursorStyle).toBe('bar');
    expect(terminal?.options.scrollback).toBe(DEFAULT_TERMINAL_APPEARANCE.scrollback);
  });

  it('退出后保留终端显示并停止转发输入', async () => {
    const write = vi.spyOn(api.terminal, 'write');
    await render(DEFAULT_TERMINAL_APPEARANCE);
    const terminal = mocks.terminals[0]!;
    terminal.input?.('a');
    await act(async () =>
      root?.render(
        <TerminalView api={api} session={{ ...session, pty: 'exited' }} themeState={themeState} />,
      ),
    );
    terminal.input?.('b');
    expect(write).toHaveBeenCalledExactlyOnceWith(session.id, 'a');
    expect(terminal.disposed).toBe(false);
    write.mockRestore();
  });

  it('外观变化时更新同一终端选项且不清空 scrollback', async () => {
    await render(DEFAULT_TERMINAL_APPEARANCE);
    const framesBefore = mocks.animationFrames.count;

    await render({
      ...DEFAULT_TERMINAL_APPEARANCE,
      fontSize: 20,
      fontFamily: 'system-mono',
      cursorStyle: 'underline',
    });

    expect(mocks.terminals).toHaveLength(1);
    const terminal = mocks.terminals[0];
    expect(terminal?.disposed).toBe(false);
    expect(terminal?.written).toEqual([]);
    expect(terminal?.options.fontSize).toBe(20);
    expect(terminal?.options.fontFamily).toBe(TERMINAL_FONT_STACKS['system-mono']);
    expect(terminal?.options.cursorStyle).toBe('underline');
    expect(mocks.animationFrames.count).toBeGreaterThan(framesBefore);
  });

  it('scrollback 上限只对新建终端生效', async () => {
    await render(DEFAULT_TERMINAL_APPEARANCE);
    const opened = mocks.terminals[0];

    await render({ ...DEFAULT_TERMINAL_APPEARANCE, scrollback: 5_000 });
    expect(opened?.options.scrollback).toBe(DEFAULT_TERMINAL_APPEARANCE.scrollback);

    await act(async () => {
      root?.unmount();
    });
    root = createRoot(container);
    await render({ ...DEFAULT_TERMINAL_APPEARANCE, scrollback: 5_000 });

    expect(mocks.terminals).toHaveLength(2);
    expect(mocks.terminals[1]?.options.scrollback).toBe(5_000);
  });

  it('布局适配信号变化时重新 fit，不重建终端', async () => {
    await render(DEFAULT_TERMINAL_APPEARANCE, 1);
    const opened = mocks.terminals[0];
    const host = container.querySelector<HTMLElement>('.terminal-surface');
    if (host === null) throw new Error('终端宿主不存在');
    Object.defineProperty(host, 'clientWidth', { configurable: true, value: 800 });
    Object.defineProperty(host, 'clientHeight', { configurable: true, value: 600 });
    const fitsBefore = mocks.fitCalls.count;

    await render(DEFAULT_TERMINAL_APPEARANCE, 2);

    expect(mocks.terminals).toHaveLength(1);
    expect(opened?.disposed).toBe(false);
    expect(mocks.fitCalls.count).toBeGreaterThan(fitsBefore);
  });
});
