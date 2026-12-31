// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DesktopApi, SessionEnvironment } from '../../preload/preload-api.js';
import { createMockDesktopApi } from '../mock-api.js';
import { NewSessionModal } from '../sessions/new-session-modal.js';
import {
  useSessionWorkspace,
  type SessionWorkspace,
  type SessionWorkspaceOptions,
} from './use-session-workspace.js';

let root: Root;
let container: HTMLDivElement;
let api: DesktopApi;
let workspace: SessionWorkspace;
let options: SessionWorkspaceOptions;

function Workspace() {
  workspace = useSessionWorkspace(api, options);
  return workspace.isNewSessionOpen ? (
    <NewSessionModal
      environment={workspace.environment}
      preferredShellKind={workspace.preferredShellKind}
      shellDetection={workspace.shellDetection}
      retryShellDetection={workspace.retryShellDetection}
      onClose={workspace.closeNewSessionModal}
      onCreate={workspace.createSession}
      sessions={workspace.sessions}
    />
  ) : (
    <div data-pane-id={workspace.focusedPaneId} />
  );
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  api = createMockDesktopApi();
  options = {
    loadPendingApproval: vi.fn(),
    menuRef: { current: null },
    openShareDialog: vi.fn(),
    outputHistoryRef: { current: new Map() },
    pruneSharedSessions: vi.fn(),
    refreshSharedSessions: vi.fn(),
    removeSharedSession: vi.fn(),
    reportError: vi.fn(),
    requestTerminalFocus: vi.fn(),
  };
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function mount(): Promise<void> {
  await act(async () => root.render(<Workspace />));
}

function element<T extends HTMLElement>(selector: string): T {
  const match = container.querySelector<T>(selector);
  if (!match) throw new Error(`找不到 ${selector}`);
  return match;
}

const submit = () => element<HTMLButtonElement>('button[type="submit"]');
const select = () => element<HTMLSelectElement>('select');

async function retry(): Promise<void> {
  const button = [...container.querySelectorAll('button')].find((item) =>
    item.textContent?.includes('重新检测'),
  );
  if (!button) throw new Error('找不到重新检测按钮');
  await act(async () => button.click());
}

async function chooseShell(kind: string): Promise<void> {
  await act(async () => {
    select().value = kind;
    select().dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('Renderer 的 DesktopApi 替身', () => {
  it('分屏预设默认关闭，设置后保留，非法值回到默认', async () => {
    expect((await api.general.getSettings()).shortcutPreset).toBe('default');
    await api.general.updateSettings({ shortcutPreset: 'iterm2' });
    await api.general.updateSettings({ themeMode: 'dark' });
    expect((await api.general.getSettings()).shortcutPreset).toBe('iterm2');
    await api.general.updateSettings(JSON.parse('{"shortcutPreset":"unknown"}'));
    expect((await api.general.getSettings()).shortcutPreset).toBe('default');
  });
});

describe('工作区入口', () => {
  it('同一 Session 重开后订阅为空，接收早于列表的首帧，保留 PTY 新发的同文重绘', async () => {
    const session = { id: 'stable', title: '终端', terminalType: 'Zsh', pty: 'running' as const };
    const list = vi.spyOn(api.sessions, 'list').mockResolvedValue([session]);
    const subscribe = vi.spyOn(api.terminal, 'onOutput');
    const emit = (data: string) => window.__synapseMockTerminalOutput?.(session.id, data);
    await mount();
    const original = options.outputHistoryRef.current;
    emit('ST_BEFORE_CLOSE');
    await act(async () => root.render(null));
    emit('ST_DURING_CLOSE');
    expect(original.get(session.id)?.map((entry) => entry.data)).toEqual(['ST_BEFORE_CLOSE']);

    let load!: () => void;
    list.mockReturnValueOnce(
      new Promise((resolve) => {
        load = () => resolve([session]);
      }),
    );
    options.outputHistoryRef = { current: new Map() };
    await mount();
    expect(subscribe).toHaveBeenCalledTimes(2);
    const reopened = options.outputHistoryRef.current;
    expect(reopened.size).toBe(0);
    emit('ST_AFTER_OPEN');
    await act(async () => load());
    expect(workspace.activeSessionId).toBe(session.id);
    expect(workspace.unseenSessionIds.size).toBe(0);
    expect(reopened.get(session.id)).toEqual([
      { sessionId: session.id, sequence: 3, data: 'ST_AFTER_OPEN' },
    ]);
    // 重绘也是新的实时事件，不能按内容去重。
    emit('ST_BEFORE_CLOSE');
    expect(reopened.get(session.id)?.at(-1)).toEqual({
      sessionId: session.id,
      sequence: 4,
      data: 'ST_BEFORE_CLOSE',
    });
    expect(original.get(session.id)).toHaveLength(1);
  });

  it.each(['single', 'pane', 'all', 'range'])(
    '关闭 %s 等待结果，超时保留未确认项并刷新 Sharing',
    async (target) => {
      const primary = {
        id: 'primary',
        title: '开发',
        terminalType: 'Zsh',
        pty: 'running' as const,
      };
      const other = { ...primary, id: 'other' };
      vi.spyOn(api.sessions, 'list').mockResolvedValueOnce([primary, other]);
      await mount();
      vi.mocked(options.refreshSharedSessions).mockClear();
      let reject!: (error: Error) => void;
      const pending = new Promise<boolean>((_, fail) => {
        reject = fail;
      });
      vi.spyOn(api.sessions, 'close').mockImplementation(async (id) =>
        id === 'primary' ? pending : true,
      );
      await act(async () => {
        if (target === 'pane') workspace.requestClosePane(workspace.focusedPaneId);
        else if (target === 'all') workspace.openCloseAllConfirmation();
        else if (target === 'range') workspace.openSessionMenu(other.id, 0, 0);
        else workspace.requestCloseConfirmation(primary);
      });
      if (target === 'range') await act(async () => workspace.closeRangeFromContextMenu('left'));
      const isOpen = () => Boolean(workspace.confirmClose || workspace.batchConfirmation);
      expect(isOpen()).toBe(true);
      let close!: Promise<void>;
      await act(async () => {
        close =
          target === 'all' || target === 'range'
            ? workspace.submitCloseBatch()
            : workspace.closeSession(primary.id);
      });
      expect(isOpen()).toBe(true);
      expect(workspace.closingPane).toBe(target === 'pane');
      await act(async () => {
        reject(new Error('尚未确认终端退出'));
        await close;
      });
      expect(isOpen()).toBe(false);
      expect(workspace.sessions).toEqual(target === 'all' ? [primary] : [primary, other]);
      expect(options.reportError).toHaveBeenCalledWith(expect.stringContaining('尚未确认终端退出'));
      expect(options.refreshSharedSessions).toHaveBeenCalledTimes(1);
    },
  );
  it('未打开批量确认或已经取消时不得关闭任何会话', async () => {
    const target = { id: 'kept', title: '保留', terminalType: 'Zsh', pty: 'running' as const };
    vi.spyOn(api.sessions, 'list').mockResolvedValue([target]);
    const close = vi.spyOn(api.sessions, 'close');
    await mount();
    await act(async () => workspace.submitCloseBatch());
    expect(close).not.toHaveBeenCalled();
    await act(async () => workspace.openCloseAllConfirmation());
    await act(async () => workspace.cancelCloseBatch());
    await act(async () => workspace.submitCloseBatch());
    expect(close).not.toHaveBeenCalled();
    expect(workspace.sessions).toEqual([target]);
  });

  it('关闭后迟到的退出状态不得重新加回已关闭 Session', async () => {
    const target = {
      id: 'late',
      title: '终端',
      terminalType: 'Zsh',
      pty: 'running' as const,
    };
    vi.spyOn(api.sessions, 'list').mockResolvedValue([target]);
    const changed = vi.spyOn(api.sessions, 'onChanged');
    await mount();
    const listener = changed.mock.calls.at(-1)?.[0];
    if (!listener) throw new Error('找不到 Session 状态监听器');
    await act(async () => workspace.openCloseAllConfirmation());
    await act(async () => workspace.submitCloseBatch());
    expect(workspace.sessions).toEqual([]);
    await act(async () => listener({ ...target, pty: 'failed' }));
    expect(workspace.sessions).toEqual([]);
    expect(workspace.layout).not.toHaveProperty('sessionId');
  });

  it('单个关闭已移除的失败会话时按幂等成功清理', async () => {
    const failed = {
      id: 'failed',
      title: '终端 1',
      terminalType: 'PowerShell',
      pty: 'failed' as const,
    };
    vi.spyOn(api.sessions, 'list').mockResolvedValue([failed]);
    vi.spyOn(api.sessions, 'close').mockResolvedValue(false);
    await mount();
    await act(async () => workspace.closeSession(failed.id));
    expect(api.sessions.close).toHaveBeenCalledWith(failed.id);
    expect(workspace.sessions).toEqual([]);
    expect(workspace.layout.type).toBe('pane');
    expect(workspace.layout).not.toHaveProperty('sessionId');
    expect(options.reportError).not.toHaveBeenCalled();
  });

  it('批量关闭时已移除的失败会话按已关闭结算且不报错', async () => {
    const failed = {
      id: 'failed',
      title: '终端 1',
      terminalType: 'PowerShell',
      pty: 'failed' as const,
    };
    const healthy = { ...failed, id: 'healthy', pty: 'running' as const };
    vi.spyOn(api.sessions, 'list').mockResolvedValueOnce([failed, healthy]);
    await mount();
    vi.spyOn(api.sessions, 'close').mockImplementation(async (id) => id === healthy.id);
    vi.spyOn(api.sessions, 'restart').mockRejectedValue(new Error('目标会话已移除或正在处理中。'));
    await act(async () => workspace.openCloseAllConfirmation());
    await act(async () => workspace.submitCloseBatch());
    expect(api.sessions.close).toHaveBeenCalledTimes(2);
    expect(workspace.sessions).toEqual([]);
    expect(workspace.layout.type).toBe('pane');
    expect(workspace.layout).not.toHaveProperty('sessionId');
    expect(options.reportError).not.toHaveBeenCalled();
    expect(options.refreshSharedSessions).toHaveBeenCalled();
  });

  it('目标已失效时并排操作不改变布局、焦点或 Session 数量', async () => {
    await mount();
    const create = vi.spyOn(api.sessions, 'create');
    const close = vi.spyOn(api.sessions, 'close');
    const before = workspace.layout;
    await act(async () => workspace.showSessionAlongside('removed-id', 'row'));
    expect(workspace.layout).toEqual(before);
    expect(options.requestTerminalFocus).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });

  it('源 Shell 不可用时不替换类型，空间不足时不创建 PTY', async () => {
    const source = {
      id: 'source',
      title: '终端',
      terminalType: 'PowerShell',
      pty: 'running' as const,
    };
    vi.spyOn(api.sessions, 'list').mockResolvedValueOnce([source]);
    const create = vi.spyOn(api.sessions, 'create');
    await mount();
    const layout = workspace.layout;
    await act(async () => workspace.splitFocusedPane('row'));
    expect(options.reportError).toHaveBeenCalledWith(expect.stringContaining('PowerShell'));
    expect(workspace.layout).toEqual(layout);
    expect(create).not.toHaveBeenCalled();
    await act(async () => workspace.openNewSessionModal());
    await act(async () => submit().click());
    expect(create).toHaveBeenCalledTimes(1);
    const current = workspace.layout;
    vi.spyOn(element('[data-pane-id]'), 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 280, 360),
    );
    await act(async () => workspace.splitFocusedPane('row'));
    expect(options.reportError).toHaveBeenCalledWith(expect.stringContaining('窗格空间不足'));
    expect(workspace.layout).toEqual(current);
    expect(create).toHaveBeenCalledTimes(1);
  });
});

describe('重新启动 Session', () => {
  it('重新启动失败时保留原位置和输出', async () => {
    const old = { id: 'old', title: '上次运行', terminalType: 'Zsh', pty: 'exited' as const };
    vi.spyOn(api.sessions, 'list').mockResolvedValue([old]);
    vi.spyOn(api.sessions, 'restart').mockRejectedValue(new Error('启动失败'));
    await mount();
    const layout = workspace.layout;
    await act(async () => window.__synapseMockTerminalOutput?.(old.id, '最后一行'));
    await act(async () => workspace.restartSession(old));
    expect(workspace.restartingSessionId).toBeUndefined();
    expect(workspace.busy).toBe(false);
    expect(workspace.layout).toEqual(layout);
    expect(workspace.sessions).toEqual([old]);
    expect(options.outputHistoryRef.current.get(old.id)?.[0]?.data).toBe('最后一行');
    expect(options.reportError).toHaveBeenCalledWith('启动失败');
  });

  it('重启等待期间手动新建的标签立即显示，重启完成后仍只有一个替换项', async () => {
    window.history.replaceState(null, '', '/?sessions=1&stale=1');
    api = createMockDesktopApi();
    window.history.replaceState(null, '', '/');
    await mount();
    const old = workspace.sessions[0]!;
    let release!: () => void;
    const response = new Promise<void>((resolve) => {
      release = resolve;
    });
    const restart = api.sessions.restart;
    vi.spyOn(api.sessions, 'restart').mockImplementation(async (id, input) => {
      const created = await restart(id, input);
      await response;
      return created;
    });
    let pending!: Promise<void>;
    await act(async () => {
      pending = workspace.restartSession(old);
    });
    await act(async () => workspace.openNewSessionModal());
    await act(async () => submit().click());
    const manual = workspace.activeSessionId;
    expect(workspace.sessions.map((item) => item.id)).toEqual([old.id, manual]);
    await act(async () => {
      release();
      await pending;
    });
    expect(workspace.sessions).toEqual(await api.sessions.list());
    expect(workspace.activeSessionId).toBe(manual);
  });

  it('拆分和重启其他 Shell 均保留手动成功的类型', async () => {
    const running = { id: 'running', title: '分屏', terminalType: 'Zsh', pty: 'running' as const };
    const exited = { ...running, id: 'old', pty: 'exited' as const };
    vi.spyOn(api.sessions, 'list').mockResolvedValue([running, exited]);
    vi.spyOn(api.sessions, 'restart').mockResolvedValue({ ...running, id: 'replacement' });
    await mount();
    await act(async () => workspace.openNewSessionModal());
    await chooseShell('bash');
    await act(async () => submit().click());
    await act(async () => workspace.selectSession(running.id));
    await act(async () => workspace.splitFocusedPane('row'));
    expect(workspace.layout.type).toBe('split');
    await act(async () => workspace.selectSession(exited.id));
    await act(async () => workspace.restartSession(exited));
    expect(workspace.activeSessionId).toBe('replacement');
    await act(async () => workspace.openNewSessionModal());
    expect(select().value).toBe('bash');
  });

  it('满额时收到早到的状态通知，旧位置只保留新 ID，其余项不变', async () => {
    window.history.replaceState(null, '', '/?sessions=20&stale=1');
    api = createMockDesktopApi();
    window.history.replaceState(null, '', '/');
    const before = await api.sessions.list();
    const old = before[0]!;
    const create = vi.spyOn(api.sessions, 'create');
    const close = vi.spyOn(api.sessions, 'close');
    await mount();
    await act(async () => workspace.selectSession(old.id));
    const paneId = workspace.focusedPaneId;
    const restart = api.sessions.restart;
    let release!: () => void;
    const response = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.spyOn(api.sessions, 'restart').mockImplementation(async (id, input) => {
      const created = await restart(id, input);
      await response;
      return created;
    });
    let pending!: Promise<void>;
    await act(async () => {
      pending = workspace.restartSession(old);
    });
    expect(workspace.sessions).toHaveLength(20);
    expect(workspace.activeSessionId).toBe(old.id);
    await act(async () => {
      release();
      await pending;
    });
    const current = workspace.sessions;
    expect(create).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(current).toHaveLength(20);
    expect(current[0]).toMatchObject({ title: old.title, pty: 'running' });
    expect(current[0]?.id).not.toBe(old.id);
    expect(current.slice(1)).toEqual(before.slice(1));
    expect(workspace.activeSessionId).toBe(current[0]?.id);
    expect(workspace.focusedPaneId).toBe(paneId);
    expect(await api.sessions.list()).toEqual(current);
  });
});

describe('新建 Session', () => {
  it('合成名称时不会因 Escape 关闭或因表单提交创建', async () => {
    await mount();
    await act(async () => workspace.openNewSessionModal());
    const create = vi.spyOn(api.sessions, 'create');
    const alias = element<HTMLInputElement>('input[type="text"]');
    await act(async () => {
      alias.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      alias.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true }),
      );
    });
    expect(workspace.isNewSessionOpen).toBe(true);
    await act(async () => element<HTMLFormElement>('form').requestSubmit());
    expect(create).not.toHaveBeenCalled();
    await act(async () => {
      alias.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
      element<HTMLFormElement>('form').requestSubmit();
    });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('前一次打开时的迟到结果不能覆盖当前可用项与手选', async () => {
    await mount();
    let resolve!: (value: SessionEnvironment) => void;
    vi.spyOn(api.sessions, 'environment').mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    await act(async () => workspace.openNewSessionModal());
    await act(async () => workspace.closeNewSessionModal());
    await act(async () => workspace.openNewSessionModal());
    await chooseShell('bash');
    expect(select().value).toBe('bash');
    await act(async () => resolve({ home: '/stale', shells: [] }));
    expect(select().value).toBe('bash');
    expect(submit().disabled).toBe(false);
  });

  it('只记住当前窗口手动成功新建的 Shell，不可用时回退首项', async () => {
    await mount();
    const initial = await api.sessions.environment();
    await act(async () => workspace.openNewSessionModal());
    await chooseShell('bash');
    await act(async () => submit().click());
    await act(async () => workspace.openNewSessionModal());
    expect(select().value).toBe('bash');
    await chooseShell('zsh');
    await act(async () => workspace.closeNewSessionModal());
    await act(async () => workspace.openNewSessionModal());
    expect(select().value).toBe('bash');
    await chooseShell('zsh');
    vi.spyOn(api.sessions, 'create').mockRejectedValueOnce(new Error('创建失败'));
    await act(async () => submit().click());
    expect(select().value).toBe('zsh');
    await act(async () => workspace.closeNewSessionModal());
    await act(async () => workspace.openNewSessionModal());
    expect(select().value).toBe('bash');
    await act(async () => workspace.closeNewSessionModal());
    vi.spyOn(api.sessions, 'environment').mockResolvedValueOnce({
      ...initial,
      shells: initial.shells.filter((shell) => shell.kind !== 'bash'),
    });
    await act(async () => workspace.openNewSessionModal());
    expect(select().value).toBe('zsh');
    await act(async () => workspace.closeNewSessionModal());
    await act(async () => root.render(null));
    await mount();
    await act(async () => workspace.openNewSessionModal());
    expect(select().value).toBe('zsh');
  });

  it('每次打开检测，失败及空结果均可保留名称重试，等待期间不能提交', async () => {
    const initial = await api.sessions.environment();
    const fresh: SessionEnvironment = { ...initial, home: '/fresh' };
    const detect = vi.spyOn(api.sessions, 'environment');
    const create = vi.spyOn(api.sessions, 'create');
    await mount();
    detect
      .mockRejectedValueOnce(new Error('检测失败'))
      .mockResolvedValueOnce({ ...initial, shells: [] });
    await act(async () => workspace.openNewSessionModal());
    expect(submit().disabled).toBe(true);
    const alias = element<HTMLInputElement>('input[type="text"]');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
        alias,
        '编辑器',
      );
      alias.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await retry();
    expect(submit().disabled).toBe(true);
    let resolve!: (value: SessionEnvironment) => void;
    detect.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    await retry();
    expect(submit().disabled).toBe(true);
    await act(async () => submit().click());
    expect(create).not.toHaveBeenCalled();
    await act(async () => resolve(fresh));
    expect(alias.value).toBe('编辑器');
    expect(select().value).toBe('zsh');
    await act(async () => submit().click());
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ cwd: '/fresh', title: '编辑器' }),
    );
  });
});
