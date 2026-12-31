// @vitest-environment jsdom
import { act, type JSX } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SessionSummary } from '../../preload/preload-api.js';
import { createMockDesktopApi } from '../mock-api.js';

let root: Root;
let App: () => JSX.Element;

// xterm 会在模块加载时探测浏览器能力，隔离这一步，避免首次编译占用单个用例时限。
beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => new EventTarget());
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  ({ App } = await import('../app.js'));
}, 20_000);

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', () =>
    Object.assign(new EventTarget(), {
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }),
  );
  Element.prototype.scrollIntoView = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  delete window.synapseTerm;
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function mount(platform: string, count = 1, savedPreset: 'iterm2' | 'default' = 'default') {
  const api = { ...createMockDesktopApi(), platform };
  if (savedPreset === 'iterm2') await api.general.updateSettings({ shortcutPreset: savedPreset });
  const write = vi.spyOn(api.terminal, 'write').mockResolvedValue(undefined);
  const create = () =>
    api.sessions.create({
      title: '终端',
      terminalType: 'Zsh',
      executable: '/bin/zsh',
      args: [],
      cwd: '/',
      env: {},
    });
  const session = await create();
  for (let i = 1; i < count; i++) await create();
  window.synapseTerm = api;
  await act(async () => root.render(<App />));
  return { write, session };
}

function terminal(): HTMLTextAreaElement {
  const target = document.querySelector<HTMLTextAreaElement>(
    '[data-focused="true"] .xterm-helper-textarea',
  );
  if (!target) throw new Error('未挂载终端');
  return target;
}

async function press(
  key: string,
  modifiers: KeyboardEventInit = {},
  target: HTMLElement = terminal(),
) {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    key,
    keyCode: key === 'Escape' ? 27 : key.toUpperCase().charCodeAt(0),
    ...modifiers,
  });
  await act(async () => {
    target.focus();
    target.dispatchEvent(event);
  });
  return event;
}

function element(selector: string): HTMLElement {
  const result = document.querySelector<HTMLElement>(selector);
  if (!result) throw new Error(`未找到 ${selector}`);
  return result;
}

async function startExecution(command: string) {
  await act(async () => window.__synapseMockMcpApproval?.(command));
  await act(async () => element('[data-decision="allow_once"]').click());
  return element('[aria-label="中断外部执行"]');
}

describe('工作区与终端按键分派', () => {
  it.each(['先结束', '先失败'])('外部执行%s仍保留中断失败提示，关闭后可继续输入', async (order) => {
    const { write, session } = await mount('win32', 2);
    const interrupt = await startExecution('first');
    let reject!: (error: Error) => void;
    write.mockReturnValueOnce(
      new Promise<void>((_, fail) => {
        reject = fail;
      }),
    );
    await act(async () => interrupt.click());
    if (order === '先失败') await act(async () => reject(new Error('写入失败')));
    await act(async () => window.__synapseMockMcpFinish?.());
    expect(document.querySelector('[data-testid="external-execution-banner"]')).toBeNull();
    expect(document.querySelector('[aria-label="中断外部执行"]')).toBeNull();
    expect(document.querySelector('[aria-label="外部执行中"]')).toBeNull();
    await press('2', { ctrlKey: true });
    if (order === '先结束') await act(async () => reject(new Error('写入失败')));
    expect(document.querySelector('[role="alert"]')).toBeNull();
    await press('1', { ctrlKey: true });
    expect(element('[role="alert"]').textContent).toContain('中断未确认：写入失败');
    const close = element('[aria-label="关闭中断提示"]');
    close.focus();
    await act(async () => close.click());
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(document.activeElement).toBe(terminal());
    await press('Escape');
    expect(write.mock.calls).toEqual([
      [session.id, '\x03'],
      [session.id, '\x1b'],
    ]);
  });

  it('外部执行期间 Session 退出时清除执行标记，保留终态操作', async () => {
    const api = createMockDesktopApi();
    const session: SessionSummary = {
      id: 'session-1',
      title: '终端',
      terminalType: 'Zsh',
      pty: 'running',
    };
    vi.spyOn(api.sessions, 'list').mockResolvedValue([session]);
    let changed!: (session: SessionSummary) => void;
    vi.spyOn(api.sessions, 'onChanged').mockImplementation((listener) => {
      changed = listener;
      return () => undefined;
    });
    window.synapseTerm = api;
    await act(async () => root.render(<App />));
    await startExecution('long-running-task');
    expect(element('[aria-label="外部执行中"]')).toBeDefined();
    await act(async () => changed({ ...session, pty: 'exited' }));
    expect(document.querySelector('[aria-label="外部执行中"]')).toBeNull();
    expect(element('[data-testid="session-ended-banner"]').textContent).toContain('重新启动');
  });

  it('总览内 Escape 优先关闭总览并保留终端查找，Enter 长按不写入终端', async () => {
    const { write } = await mount('win32', 2);
    await press('f', { ctrlKey: true });
    await press('O', { ctrlKey: true, shiftKey: true });
    const open = [
      ...document.querySelectorAll<HTMLButtonElement>('.session-all-footer button'),
    ].find((button) => button.textContent === '打开会话总览');
    expect(open).toBeDefined();
    await act(async () => open!.click());
    const input = element('[aria-label="搜索总览会话"]');
    expect(document.activeElement).toBe(input);
    await press('ArrowDown', {}, input);
    await press('Enter', {}, input);
    const second = (await window.synapseTerm!.sessions.list())[1]!;
    expect(element('[data-focused="true"]').dataset.sessionId).toBe(second.id);
    await press('Enter', { repeat: true });
    expect(write).not.toHaveBeenCalled();
    await press('Escape', {}, input);
    expect(document.querySelector('[aria-label="会话总览"]')).toBeNull();
    expect(document.querySelector('[role="search"]')).not.toBeNull();
    expect(document.activeElement).toBe(terminal());
    await press('Escape', { repeat: true });
    expect(document.querySelector('[role="search"]')).not.toBeNull();
    expect(write).not.toHaveBeenCalled();
    await press('Escape');
    expect(document.querySelector('[role="search"]')).toBeNull();
    expect(write).not.toHaveBeenCalled();
  });

  it.each(['darwin', 'win32'])('%s 可用快捷键查找全部会话，Escape 只关闭上层', async (platform) => {
    const { write } = await mount(platform);
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    const mod = platform === 'darwin' ? { metaKey: true } : { ctrlKey: true };
    await press('f', mod);
    await press('O', { ...mod, shiftKey: true });
    const input = element('.session-all-popover input');
    // 两个快捷键落在同一帧内时，过期的搜索聚焦请求也不能抢走键盘。
    await act(async () => {
      vi.advanceTimersToNextFrame();
    });
    expect(document.activeElement).toBe(input);
    await press('Escape', {}, input);
    expect(document.activeElement).toBe(element('[role="tab"][aria-selected="true"]'));
    expect(document.querySelector('[role="search"]')).not.toBeNull();
    expect(write).not.toHaveBeenCalled();
  });

  it('保留未绑定数字、重复分屏和窗格移动按键，避免写入终端', async () => {
    const { write } = await mount('win32');
    const selected = element('[role="tab"][aria-selected="true"]');
    await press('9', { ctrlKey: true });
    await press('D', { ctrlKey: true, shiftKey: true, repeat: true });
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
      const event = await press(key, { ctrlKey: true, altKey: true });
      expect(event.defaultPrevented).toBe(true);
    }
    expect(document.querySelectorAll('[role="tab"]')).toHaveLength(1);
    expect(selected.getAttribute('aria-selected')).toBe('true');
    expect(write).not.toHaveBeenCalled();
  });

  it('macOS 保存和恢复分屏预设后，实际按键与工具提示同步更新', async () => {
    const { write } = await mount('darwin');
    const right = 'button[aria-label="向右拆分窗格"]';
    const down = 'button[aria-label="向下拆分窗格"]';
    const switchPreset = async (): Promise<void> => {
      await act(async () => element('button[aria-label="设置"]').click());
      const general = [...document.querySelectorAll<HTMLButtonElement>('.settings-nav-item')].find(
        (button) => button.textContent?.includes('通用'),
      );
      if (!general) throw new Error('未找到通用设置');
      await act(async () => general.click());
      await act(async () => element('input[aria-label="使用 iTerm2 分屏快捷键"]').click());
      await act(async () => element('button[aria-label="返回工作区"]').click());
    };
    expect(element(right).title).toContain('⌘⇧D');
    await switchPreset();
    expect(element(right).title).toContain('⌘D');
    expect(element(down).title).toContain('⌘⇧D');
    await press('d', { metaKey: true });
    expect(document.querySelectorAll('.split-pane-split.is-row')).toHaveLength(1);
    await press('D', { metaKey: true, shiftKey: true });
    expect(document.querySelectorAll('.split-pane-split.is-column')).toHaveLength(1);
    await switchPreset();
    expect(element(right).title).toContain('⌘⇧D');
    expect(element(down).title).toContain('⌘⇧E');
    await press('D', { metaKey: true, shiftKey: true });
    expect(document.querySelectorAll('.split-pane-split.is-row')).toHaveLength(2);
    await press('E', { metaKey: true, shiftKey: true });
    expect(document.querySelectorAll('.split-pane-split.is-column')).toHaveLength(2);
    expect(write).not.toHaveBeenCalled();
  });

  it('macOS 重新加载保存的预设后，命令面板按提示方向拆分', async () => {
    const { write } = await mount('darwin', 1, 'iterm2');
    await press('P', { metaKey: true, shiftKey: true });
    const right = element('[data-command-id="split-right"]');
    expect(right.querySelector('kbd')?.textContent).toBe('⌘D');
    expect(element('[data-command-id="split-down"] kbd').textContent).toBe('⌘⇧D');
    await act(async () => {
      right.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    });
    expect(document.querySelectorAll('.split-pane-split')).toHaveLength(0);
    await act(async () => right.click());
    expect(document.querySelector('[aria-label="命令面板"]')).toBeNull();
    expect(document.querySelectorAll('.split-pane-split.is-row')).toHaveLength(1);
    expect(write).not.toHaveBeenCalled();
  });

  it('macOS 用快捷键逐个查看会话，全部会话按钮保留快捷键并更新提示', async () => {
    const { write } = await mount('darwin', 3);
    const button = element('button[aria-label="全部会话"]');
    const title = '全部会话 (⌘⇧O)';
    expect(button.title).toBe(title);
    const sessions = await window.synapseTerm!.sessions.list();
    await act(async () => {
      for (const session of sessions) window.__synapseMockTerminalOutput?.(session.id, '输出');
    });
    expect(button.title).toBe(`${title}，2 个会话有新输出`);
    await press('2', { metaKey: true });
    expect(button.title).toBe(`${title}，1 个会话有新输出`);
    await press('3', { metaKey: true });
    expect(button.title).toBe(title);
    expect(write).not.toHaveBeenCalled();
  });

  it('没有活动标签时，关闭快速切换回到全部会话按钮', async () => {
    window.synapseTerm = createMockDesktopApi();
    await act(async () => root.render(<App />));
    const button = element('button[aria-label="全部会话"]');
    await press('O', { ctrlKey: true, shiftKey: true }, button);
    await press('Escape', {}, element('[aria-label="搜索会话"]'));
    expect(document.activeElement).toBe(button);
  });

  it('长按 Escape 只取消最上层，终端自身的连续 Escape 仍可重复', async () => {
    const { write, session } = await mount('win32', 2);
    await press('f', { ctrlKey: true });
    const search = element('[role="search"] input');
    await press('O', { ctrlKey: true, shiftKey: true }, search);
    await press('Escape', {}, element('[aria-label="搜索会话"]'));
    const tab = element('[role="tab"][aria-selected="true"]');
    await press('Escape', { repeat: true }, tab);
    expect(document.querySelector('[role="search"] input')).toBe(search);
    expect(document.activeElement).toBe(tab);

    await press('Escape', {}, tab);
    expect(document.querySelector('[role="search"]')).toBeNull();
    await press('Escape', { repeat: true });
    expect(write).not.toHaveBeenCalled();

    await press('Escape');
    await press('Escape', { repeat: true });
    expect(write.mock.calls).toEqual([
      [session.id, '\x1b'],
      [session.id, '\x1b'],
    ]);
  });

  it('搜索打开后重新聚焦终端，第一次 Escape 只关搜索，第二次才发送 ESC', async () => {
    const { write, session } = await mount('win32');
    await press('f', { ctrlKey: true });
    element('[role="search"] input').focus();
    await press('Escape');
    expect(document.querySelector('[role="search"]')).toBeNull();
    expect(write).not.toHaveBeenCalled();
    await press('Escape');
    expect(write.mock.calls).toEqual([[session.id, '\x1b']]);
  });

  it('非活动标签的菜单优先于全局关闭和背后的搜索', async () => {
    const { write } = await mount('darwin', 2);
    await press('f', { metaKey: true });
    await act(async () => {
      element('[role="tab"][aria-selected="false"]').dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
      );
    });
    const menuItem = element('[role="menuitem"]');
    await press('w', { metaKey: true }, menuItem);
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    await press('Escape', {}, menuItem);
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.querySelector('[role="search"]')).not.toBeNull();
    expect(write).not.toHaveBeenCalled();
  });

  it('从其他会话的菜单返回标签按 F2 时，只保留当前标签的重命名框', async () => {
    const { write } = await mount('win32', 2);
    await press('F10', { shiftKey: true }, element('[role="tab"][aria-selected="false"]'));
    const menu = element('[role="menu"]');
    const tab = element('[role="tab"][aria-selected="true"]');
    await press('F2', {}, tab);
    expect(menu.isConnected).toBe(false);
    const name = element('[aria-label="重命名会话"] input');
    expect(document.activeElement).toBe(name);
    await press('Escape', {}, name);
    expect(document.activeElement).toBe(terminal());
    expect(write).not.toHaveBeenCalled();
  });

  it('合成期间的 Esc 和 229 不会改变正在搜索的工作区', async () => {
    await mount('win32');
    await press('f', { ctrlKey: true });
    const input = element('[role="search"] input');
    for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
      expect((await press('Escape', init, input)).defaultPrevented).toBe(false);
      expect(document.querySelector('[role="search"] input')).toBe(input);
    }
    await press('Escape', {}, input);
    expect(document.querySelector('[role="search"]')).toBeNull();
  });

  it.each(['win32', 'linux'])(
    '%s 即使读到 iTerm2 预设也保留 Ctrl+D、原分屏组合与 Ctrl+Tab',
    async (platform) => {
      const { write, session } = await mount(platform, 2, 'iterm2');
      const tab = element('[role="tab"][aria-selected="true"]');
      await press('d', { ctrlKey: true });
      await press('Tab', { ctrlKey: true, keyCode: 9 });
      expect(tab.getAttribute('aria-selected')).toBe('false');
      await press('Tab', { ctrlKey: true, shiftKey: true, keyCode: 9 });
      expect(tab.getAttribute('aria-selected')).toBe('true');
      await press('D', { ctrlKey: true, shiftKey: true });
      await press('E', { ctrlKey: true, shiftKey: true });
      expect(document.querySelectorAll('.split-pane-split.is-row')).toHaveLength(1);
      expect(document.querySelectorAll('.split-pane-split.is-column')).toHaveLength(1);
      expect(write.mock.calls).toEqual([[session.id, '\x04']]);
    },
  );

  it('macOS 的 Cmd+数字、Ctrl+Tab 和 Cmd+W 只执行界面动作', async () => {
    const { write } = await mount('darwin', 3);
    const tabs = document.querySelectorAll('[role="tab"]');
    await press('3', { metaKey: true });
    expect(tabs[2]?.getAttribute('aria-selected')).toBe('true');
    await press('Tab', { ctrlKey: true, keyCode: 9 });
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true');
    await press('w', { metaKey: true });
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull();
    expect(write).not.toHaveBeenCalled();
  });

  it('macOS 的 Cmd+T 打开新建窗口，不写终端', async () => {
    const { write } = await mount('darwin');
    await press('t', { metaKey: true });
    expect(document.querySelector('form[aria-label="新建终端会话"]')).not.toBeNull();
    expect(write).not.toHaveBeenCalled();
  });

  it('macOS 把裸 Ctrl 组合原样交给真实 xterm 编码', async () => {
    const { write, session } = await mount('darwin');
    for (const key of ['f', 't', 'w', '3', '4', '5', '6', '7', '8']) {
      await press(key, { ctrlKey: true });
    }
    expect(write.mock.calls).toEqual(
      ['\x06', '\x14', '\x17', '\x1b', '\x1c', '\x1d', '\x1e', '\x1f', '\x7f'].map((byte) => [
        session.id,
        byte,
      ]),
    );
    expect(
      document.querySelector('[role="search"], [role="dialog"], [role="alertdialog"]'),
    ).toBeNull();
  });
});
