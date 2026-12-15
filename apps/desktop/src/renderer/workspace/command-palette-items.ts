import type { Dispatch, SetStateAction } from 'react';

import type { SessionSummary } from '../../preload/preload-api.js';
import {
  TERMINAL_FONT_SIZE_MAX,
  TERMINAL_FONT_SIZE_MIN,
  type ShortcutPreset,
} from '../../shared/contracts.js';
import type { PaneDirection } from './layout/pane-tree.js';
import { prototypeTerminalMetrics } from '../terminal/prototype-terminal.js';
import { getShortcutLabel, type WorkspaceShortcutKey } from './shortcuts.js';
import type { ViewMode } from './types.js';

/** 命令面板中的单条命令：纯数据描述，执行时才调用工作区回调。 */
export interface CommandPaletteItem {
  disabledReason?: string;
  enabled: boolean;
  id: string;
  keywords: readonly string[];
  label: string;
  run: () => void;
  shortcut?: string;
}

/** 命令注册表复用的现有工作区回调；不新增 Session、Sharing 或 MCP 语义。 */
export interface CommandPaletteActions {
  backToWorkspace: () => void;
  openNewSession: () => void;
  openSearch: () => void;
  openSettings: () => void;
  requestCloseAllSessions: () => void;
  requestCloseSession: (session: SessionSummary) => void;
  requestRename: (session: SessionSummary) => void;
  requestTerminalFocus: () => void;
  selectSession: (sessionId: string) => void;
  setFontSize: Dispatch<SetStateAction<number>>;
  splitPane: (direction: PaneDirection) => void;
  toggleAllSessions: () => void;
  shareSession: (session: SessionSummary) => void | Promise<void>;
  unshareSession: (sessionId: string) => void | Promise<void>;
}

export interface BuildCommandPaletteOptions {
  actions: CommandPaletteActions;
  activeSession: SessionSummary | undefined;
  isMac: boolean;
  sessions: SessionSummary[];
  shortcutPreset: ShortcutPreset;
  sharedSessionIds: ReadonlySet<string>;
  view: ViewMode;
}

/** 按标题与关键词过滤命令；空查询返回全部命令。 */
export function filterCommandPaletteItems(
  items: readonly CommandPaletteItem[],
  query: string,
): CommandPaletteItem[] {
  const normalized = query.trim().toLowerCase();
  if (normalized.length === 0) return [...items];
  return items.filter(
    (item) =>
      item.label.toLowerCase().includes(normalized) ||
      item.keywords.some((keyword) => keyword.toLowerCase().includes(normalized)),
  );
}

/** 禁用命令保持可见但不可执行。 */
export function executeCommandPaletteItem(item: CommandPaletteItem): boolean {
  if (!item.enabled) return false;
  item.run();
  return true;
}

function adjacentSession(
  sessions: readonly SessionSummary[],
  activeSession: SessionSummary | undefined,
  delta: 1 | -1,
): SessionSummary | undefined {
  if (sessions.length < 2) return undefined;
  const currentIndex = sessions.findIndex((session) => session.id === activeSession?.id);
  const baseIndex = currentIndex < 0 ? (delta > 0 ? -1 : 0) : currentIndex;
  return sessions[(baseIndex + delta + sessions.length) % sessions.length];
}

/**
 * 从当前 Session、共享集合与既有回调构建命令注册表。
 * 可用性随状态变化重新计算；禁用原因直接写入命令项。
 */
export function buildCommandPaletteItems({
  actions,
  activeSession,
  isMac,
  sessions,
  shortcutPreset,
  sharedSessionIds,
  view,
}: BuildCommandPaletteOptions): CommandPaletteItem[] {
  const shortcut = (key: WorkspaceShortcutKey): string =>
    getShortcutLabel(key, isMac, shortcutPreset);
  const sessionRequiredReason = activeSession === undefined ? '当前没有活动 Session' : undefined;
  const adjacencyReason = sessions.length < 2 ? '至少需要两个会话' : undefined;
  const closeAllReason = sessions.length === 0 ? '当前没有可关闭的会话' : undefined;
  const requiresWorkspace = view !== 'workspace' ? '请先返回工作区' : undefined;
  const requiresActivePane = requiresWorkspace ?? sessionRequiredReason;
  const settingsReason = view === 'settings' ? '当前已在设置' : undefined;
  const workspaceReason = view === 'workspace' ? '当前已在工作区' : undefined;
  const isShared = activeSession !== undefined && sharedSessionIds.has(activeSession.id);

  const nextSession = adjacentSession(sessions, activeSession, 1);
  const previousSession = adjacentSession(sessions, activeSession, -1);

  const items: CommandPaletteItem[] = [
    {
      enabled: true,
      id: 'new-session',
      keywords: ['新建', '创建', '会话', '终端', 'create', 'new', 'session'],
      label: '新建会话',
      run: actions.openNewSession,
      shortcut: shortcut('newSession'),
    },
    {
      enabled: activeSession !== undefined,
      id: 'close-session',
      keywords: ['关闭', '当前', '会话', 'close', 'current', 'session'],
      label: '关闭当前会话',
      run: () => {
        if (activeSession !== undefined) actions.requestCloseSession(activeSession);
      },
      ...(sessionRequiredReason === undefined ? {} : { disabledReason: sessionRequiredReason }),
      shortcut: shortcut('closeSession'),
    },
    {
      enabled: nextSession !== undefined,
      id: 'next-session',
      keywords: ['下一个', '下一', '切换', 'next', 'tab', 'switch'],
      label: '下一个会话',
      run: () => {
        if (nextSession !== undefined) actions.selectSession(nextSession.id);
      },
      ...(adjacencyReason === undefined ? {} : { disabledReason: adjacencyReason }),
      shortcut: shortcut('nextSession'),
    },
    {
      enabled: previousSession !== undefined,
      id: 'previous-session',
      keywords: ['上一个', '上一', '切换', 'previous', 'prev', 'tab'],
      label: '上一个会话',
      run: () => {
        if (previousSession !== undefined) actions.selectSession(previousSession.id);
      },
      ...(adjacencyReason === undefined ? {} : { disabledReason: adjacencyReason }),
      shortcut: shortcut('previousSession'),
    },
    {
      enabled: activeSession !== undefined,
      id: 'rename-session',
      keywords: ['重命名', '名称', 'rename', 'alias', 'title'],
      label: '重命名当前会话',
      run: () => {
        if (activeSession !== undefined) actions.requestRename(activeSession);
      },
      ...(sessionRequiredReason === undefined ? {} : { disabledReason: sessionRequiredReason }),
    },
    {
      enabled: requiresActivePane === undefined,
      id: 'search-terminal',
      keywords: ['搜索', '查找', '终端', '输出', 'search', 'find', 'terminal'],
      label: '搜索终端',
      run: actions.openSearch,
      ...(requiresActivePane === undefined ? {} : { disabledReason: requiresActivePane }),
      shortcut: shortcut('searchTerminal'),
    },
    {
      enabled: requiresWorkspace === undefined,
      id: 'all-sessions',
      keywords: ['全部会话', '快速切换', '查找会话', 'sessions', 'switch'],
      label: '全部会话',
      run: actions.toggleAllSessions,
      ...(requiresWorkspace === undefined ? {} : { disabledReason: requiresWorkspace }),
      shortcut: shortcut('allSessions'),
    },
    {
      enabled: requiresActivePane === undefined,
      id: 'split-right',
      keywords: ['分屏', '左右', '拆分', 'split', 'right'],
      label: '向右拆分窗格',
      run: () => actions.splitPane('row'),
      ...(requiresActivePane === undefined ? {} : { disabledReason: requiresActivePane }),
      shortcut: shortcut('splitRight'),
    },
    {
      enabled: requiresActivePane === undefined,
      id: 'split-down',
      keywords: ['分屏', '上下', '拆分', 'split', 'down'],
      label: '向下拆分窗格',
      run: () => actions.splitPane('column'),
      ...(requiresActivePane === undefined ? {} : { disabledReason: requiresActivePane }),
      shortcut: shortcut('splitDown'),
    },
  ];

  if (activeSession === undefined) {
    items.push(
      {
        enabled: false,
        id: 'share-session',
        keywords: ['共享', '分享', 'share', 'mcp'],
        label: '共享当前会话',
        run: () => undefined,
        disabledReason: '当前没有活动 Session',
      },
      {
        enabled: false,
        id: 'unshare-session',
        keywords: ['取消共享', '共享', 'unshare', 'share', 'mcp'],
        label: '取消共享当前会话',
        run: () => undefined,
        disabledReason: '当前没有活动 Session',
      },
    );
  } else if (isShared) {
    items.push({
      enabled: true,
      id: 'unshare-session',
      keywords: ['取消共享', '共享', 'unshare', 'share', 'mcp'],
      label: '取消共享当前会话',
      run: () => {
        void actions.unshareSession(activeSession.id);
        actions.requestTerminalFocus();
      },
    });
  } else {
    items.push({
      enabled: true,
      id: 'share-session',
      keywords: ['共享', '分享', 'share', 'mcp'],
      label: '共享当前会话',
      run: () => {
        void actions.shareSession(activeSession);
      },
    });
  }

  items.push(
    {
      enabled: sessions.length > 0,
      id: 'close-all-sessions',
      keywords: ['关闭', '全部', '所有', 'close', 'all', 'sessions'],
      label: '关闭全部会话',
      run: actions.requestCloseAllSessions,
      ...(closeAllReason === undefined ? {} : { disabledReason: closeAllReason }),
    },
    {
      enabled: settingsReason === undefined,
      id: 'open-settings',
      keywords: ['设置', '偏好', 'settings', 'preferences', 'options'],
      label: '打开设置',
      run: actions.openSettings,
      ...(settingsReason === undefined ? {} : { disabledReason: settingsReason }),
      ...(view === 'workspace' ? { shortcut: shortcut('openSettings') } : {}),
    },
    {
      enabled: workspaceReason === undefined,
      id: 'back-to-workspace',
      keywords: ['返回', '工作区', 'workspace', 'back', 'terminal'],
      label: '返回工作区',
      run: actions.backToWorkspace,
      ...(workspaceReason === undefined ? {} : { disabledReason: workspaceReason }),
      ...(view === 'settings' ? { shortcut: shortcut('openSettings') } : {}),
    },
    {
      enabled: true,
      id: 'zoom-in',
      keywords: ['放大', '字号', '字体', 'zoom', 'font', 'increase'],
      label: '放大字号',
      run: () => {
        actions.setFontSize((current) => Math.min(TERMINAL_FONT_SIZE_MAX, current + 1));
        actions.requestTerminalFocus();
      },
      shortcut: shortcut('zoomIn'),
    },
    {
      enabled: true,
      id: 'zoom-out',
      keywords: ['缩小', '字号', '字体', 'zoom', 'font', 'decrease'],
      label: '缩小字号',
      run: () => {
        actions.setFontSize((current) => Math.max(TERMINAL_FONT_SIZE_MIN, current - 1));
        actions.requestTerminalFocus();
      },
      shortcut: shortcut('zoomOut'),
    },
    {
      enabled: true,
      id: 'zoom-reset',
      keywords: ['重置', '默认', '字号', '字体', 'zoom', 'font', 'reset'],
      label: '重置字号',
      run: () => {
        actions.setFontSize(prototypeTerminalMetrics.fontSize);
        actions.requestTerminalFocus();
      },
      shortcut: shortcut('zoomReset'),
    },
  );

  return items;
}
