import { describe, expect, it, vi } from 'vitest';

import type { SessionSummary } from '../../preload/preload-api.js';
import {
  buildCommandPaletteItems,
  executeCommandPaletteItem,
  filterCommandPaletteItems,
  type CommandPaletteActions,
} from './command-palette-items.js';
import type { ViewMode } from './types.js';

const firstSession: SessionSummary = {
  id: 'session-1',
  title: '构建',
  terminalType: 'Git Bash',
  pty: 'running',
};

const secondSession: SessionSummary = {
  id: 'session-2',
  title: '日志',
  terminalType: 'PowerShell',
  pty: 'running',
};

function createActions(): CommandPaletteActions {
  return {
    backToWorkspace: vi.fn(),
    openNewSession: vi.fn(),
    openSearch: vi.fn(),
    openSettings: vi.fn(),
    requestCloseAllSessions: vi.fn(),
    requestCloseSession: vi.fn(),
    requestRename: vi.fn(),
    requestTerminalFocus: vi.fn(),
    selectSession: vi.fn(),
    setFontSize: vi.fn(),
    splitPane: vi.fn(),
    toggleAllSessions: vi.fn(),
    shareSession: vi.fn(),
    unshareSession: vi.fn(),
  };
}

function createRegistry(
  overrides: {
    activeSession?: SessionSummary | undefined;
    isMac?: boolean;
    shortcutPreset?: 'default' | 'iterm2';
    sessions?: SessionSummary[];
    sharedSessionIds?: ReadonlySet<string>;
    view?: ViewMode;
  } = {},
): { actions: CommandPaletteActions; items: ReturnType<typeof buildCommandPaletteItems> } {
  const actions = createActions();
  const items = buildCommandPaletteItems({
    actions,
    activeSession: 'activeSession' in overrides ? overrides.activeSession : firstSession,
    isMac: overrides.isMac ?? false,
    shortcutPreset: overrides.shortcutPreset ?? 'default',
    sessions: overrides.sessions ?? [firstSession],
    sharedSessionIds: overrides.sharedSessionIds ?? new Set<string>(),
    view: overrides.view ?? 'workspace',
  });
  return { actions, items };
}

describe('filterCommandPaletteItems', () => {
  it('按标题匹配并保留命令顺序', () => {
    const { items } = createRegistry();
    const filtered = filterCommandPaletteItems(items, '设置');
    expect(filtered.map((item) => item.id)).toEqual(['open-settings']);
  });

  it('按关键词匹配大小写不敏感', () => {
    const { items } = createRegistry();
    const filtered = filterCommandPaletteItems(items, 'FONT');
    expect(filtered.map((item) => item.id)).toEqual(['zoom-in', 'zoom-out', 'zoom-reset']);
  });

  it('空查询返回全部命令', () => {
    const { items } = createRegistry();
    expect(filterCommandPaletteItems(items, '   ')).toHaveLength(items.length);
  });

  it('没有匹配时返回空列表', () => {
    const { items } = createRegistry();
    expect(filterCommandPaletteItems(items, '不存在的命令')).toEqual([]);
  });
});

describe('buildCommandPaletteItems', () => {
  it.each([
    [true, 'default', '⌘⇧D', '⌘⇧E', '⌘⇧O'],
    [true, 'iterm2', '⌘D', '⌘⇧D', '⌘⇧O'],
    [false, 'iterm2', 'Ctrl+Shift+D', 'Ctrl+Shift+E', 'Ctrl+Shift+O'],
  ] as const)(
    '分屏与快速切换显示并执行当前键位（macOS=%s，%s）',
    (isMac, shortcutPreset, right, down, all) => {
      const { actions, items } = createRegistry({ isMac, shortcutPreset });
      for (const [id, hint] of [
        ['split-right', right],
        ['split-down', down],
        ['all-sessions', all],
      ]) {
        const command = items.find((item) => item.id === id);
        expect(command?.shortcut).toBe(hint);
        if (!command) throw new Error(`未找到 ${id}`);
        expect(executeCommandPaletteItem(command)).toBe(true);
      }
      expect(actions.splitPane).toHaveBeenNthCalledWith(1, 'row');
      expect(actions.splitPane).toHaveBeenNthCalledWith(2, 'column');
      expect(actions.toggleAllSessions).toHaveBeenCalledOnce();
    },
  );

  it('提供规格要求的最小命令目录', () => {
    const { items } = createRegistry();
    expect(items.map((item) => item.id)).toEqual(
      expect.arrayContaining([
        'new-session',
        'close-session',
        'next-session',
        'previous-session',
        'rename-session',
        'search-terminal',
        'open-settings',
        'back-to-workspace',
        'share-session',
        'zoom-in',
        'zoom-out',
        'zoom-reset',
        'close-all-sessions',
      ]),
    );
  });

  it('没有活动 Session 时禁用依赖 Session 的命令并说明原因', () => {
    const { items } = createRegistry({ activeSession: undefined, sessions: [] });
    const byId = new Map(items.map((item) => [item.id, item]));

    for (const id of ['close-session', 'rename-session', 'share-session', 'search-terminal']) {
      const item = byId.get(id);
      expect(item?.enabled).toBe(false);
      expect(item?.disabledReason?.length).toBeGreaterThan(0);
    }
    expect(byId.get('new-session')?.enabled).toBe(true);
    expect(byId.get('open-settings')?.enabled).toBe(true);
    expect(byId.get('close-all-sessions')?.enabled).toBe(false);
    expect(byId.get('close-all-sessions')?.disabledReason?.length).toBeGreaterThan(0);
  });

  it.each([
    { sessions: [], activeSession: undefined },
    { sessions: [firstSession], activeSession: firstSession },
  ])('没有可切换目标时禁用两个命令并说明原因（$sessions.length 项）', (options) => {
    const { items } = createRegistry(options);
    for (const id of ['next-session', 'previous-session']) {
      const command = items.find((item) => item.id === id);
      expect(command?.enabled).toBe(false);
      expect(command?.disabledReason?.length).toBeGreaterThan(0);
    }
  });

  it.each([
    { sessions: [firstSession], previous: firstSession },
    { sessions: [firstSession, secondSession], previous: secondSession },
  ])('空窗格从首尾选择会话（$sessions.length 项）', ({ sessions, previous }) => {
    const { actions, items } = createRegistry({ activeSession: undefined, sessions });
    for (const id of ['next-session', 'previous-session']) {
      const command = items.find((item) => item.id === id);
      if (!command) throw new Error(`未找到 ${id}`);
      expect(executeCommandPaletteItem(command)).toBe(true);
      expect(command.disabledReason).toBeUndefined();
    }
    expect(actions.selectSession).toHaveBeenNthCalledWith(1, firstSession.id);
    expect(actions.selectSession).toHaveBeenNthCalledWith(2, previous.id);
  });

  it('多个 Session 时下一个命令选择相邻会话', () => {
    const { actions, items } = createRegistry({
      activeSession: firstSession,
      sessions: [firstSession, secondSession],
    });
    const next = items.find((item) => item.id === 'next-session');
    expect(next?.enabled).toBe(true);
    if (next === undefined) throw new Error('缺少下一个会话命令');
    expect(executeCommandPaletteItem(next)).toBe(true);
    expect(actions.selectSession).toHaveBeenCalledWith(secondSession.id);
  });

  it('共享状态在共享与取消共享命令之间切换', () => {
    const unshared = createRegistry();
    expect(unshared.items.some((item) => item.id === 'share-session')).toBe(true);
    expect(unshared.items.some((item) => item.id === 'unshare-session')).toBe(false);

    const shared = createRegistry({ sharedSessionIds: new Set([firstSession.id]) });
    expect(shared.items.some((item) => item.id === 'share-session')).toBe(false);
    expect(shared.items.some((item) => item.id === 'unshare-session')).toBe(true);
  });

  it('设置视图启用返回工作区并禁用打开设置', () => {
    const { items } = createRegistry({ view: 'settings' });
    const byId = new Map(items.map((item) => [item.id, item]));
    expect(byId.get('back-to-workspace')?.enabled).toBe(true);
    expect(byId.get('open-settings')?.enabled).toBe(false);
    expect(byId.get('open-settings')?.disabledReason?.length).toBeGreaterThan(0);
  });

  it('为存在既有快捷键的命令显示平台对应的提示', () => {
    const windows = createRegistry();
    expect(windows.items.find((item) => item.id === 'search-terminal')?.shortcut).toBe('Ctrl+F');
    const mac = createRegistry({ isMac: true });
    expect(mac.items.find((item) => item.id === 'search-terminal')?.shortcut).toBe('⌘F');
  });
});

describe('executeCommandPaletteItem', () => {
  it('禁用命令不可执行且保留原因', () => {
    const { actions, items } = createRegistry({ activeSession: undefined, sessions: [] });
    const close = items.find((item) => item.id === 'close-session');
    expect(close?.enabled).toBe(false);
    expect(close?.disabledReason).toBe('当前没有活动 Session');
    if (close === undefined) throw new Error('缺少关闭命令');
    expect(executeCommandPaletteItem(close)).toBe(false);
    expect(actions.requestCloseSession).not.toHaveBeenCalled();
  });

  it('启用命令执行对应回调', () => {
    const { actions, items } = createRegistry();
    const rename = items.find((item) => item.id === 'rename-session');
    if (rename === undefined) throw new Error('缺少重命名命令');
    expect(executeCommandPaletteItem(rename)).toBe(true);
    expect(actions.requestRename).toHaveBeenCalledWith(firstSession);
  });
});
