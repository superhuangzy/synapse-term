import type { ShortcutPreset } from '../../shared/contracts.js';

const DEFAULT_SPLITS = {
  splitRight: { key: 'd', shift: true, label: '⌘⇧D' },
  splitDown: { key: 'e', shift: true, label: '⌘⇧E' },
};
const ITERM2_SPLITS = {
  splitRight: { key: 'd', shift: false, label: '⌘D' },
  splitDown: DEFAULT_SPLITS.splitRight,
};

/** 分派和提示共用键位，非 macOS 永远不将 Ctrl+D 用作拆分。 */
export function getSplitShortcuts(isMac: boolean, preset: ShortcutPreset = 'default') {
  return isMac && preset === 'iterm2' ? ITERM2_SPLITS : DEFAULT_SPLITS;
}

/**
 * 工作区快捷键清单：稳定标识、键位、平台显示与说明。
 * 命令面板提示从该常量读取，docs/reference/shortcuts.md 由一致性测试锁定。
 */
export interface WorkspaceShortcut {
  description: string;
  display: {
    mac: string;
    other: string;
  };
  id: string;
  keys: string;
}

export const WORKSPACE_SHORTCUTS = {
  commandPalette: {
    id: 'command-palette',
    keys: 'Ctrl/Cmd+Shift+P',
    display: { mac: '⌘⇧P', other: 'Ctrl+Shift+P' },
    description: '打开或关闭命令面板',
  },
  allSessions: {
    id: 'all-sessions',
    keys: 'Ctrl/Cmd+Shift+O',
    display: { mac: '⌘⇧O', other: 'Ctrl+Shift+O' },
    description: '打开全部会话',
  },
  newSession: {
    id: 'new-session',
    keys: 'Ctrl/Cmd+T',
    display: { mac: '⌘T', other: 'Ctrl+T' },
    description: '新建会话',
  },
  closeSession: {
    id: 'close-session',
    keys: 'Ctrl/Cmd+W',
    display: { mac: '⌘W', other: 'Ctrl+W' },
    description: '关闭当前会话',
  },
  splitRight: {
    id: 'split-right',
    keys: 'Ctrl/Cmd+Shift+D',
    display: { mac: DEFAULT_SPLITS.splitRight.label, other: 'Ctrl+Shift+D' },
    description: '向右拆分焦点窗格',
  },
  splitDown: {
    id: 'split-down',
    keys: 'Ctrl/Cmd+Shift+E',
    display: { mac: DEFAULT_SPLITS.splitDown.label, other: 'Ctrl+Shift+E' },
    description: '向下拆分焦点窗格',
  },
  movePaneFocus: {
    id: 'move-pane-focus',
    keys: 'Ctrl/Cmd+Alt+Arrow',
    display: { mac: '⌘⌥+方向键', other: 'Ctrl+Alt+方向键' },
    description: '按方向移动窗格焦点',
  },
  nextSession: {
    id: 'next-session',
    keys: 'Ctrl+Tab',
    display: { mac: 'Ctrl+Tab', other: 'Ctrl+Tab' },
    description: '切换到下一个会话',
  },
  previousSession: {
    id: 'previous-session',
    keys: 'Ctrl+Shift+Tab',
    display: { mac: 'Ctrl+Shift+Tab', other: 'Ctrl+Shift+Tab' },
    description: '切换到上一个会话',
  },
  selectSession: {
    id: 'select-session',
    keys: 'Ctrl/Cmd+1…9',
    display: { mac: '⌘1…⌘9', other: 'Ctrl+1…Ctrl+9' },
    description: '切换到第 1 到第 9 个会话',
  },
  searchTerminal: {
    id: 'search-terminal',
    keys: 'Ctrl/Cmd+F',
    display: { mac: '⌘F', other: 'Ctrl+F' },
    description: '搜索终端输出',
  },
  zoomIn: {
    id: 'zoom-in',
    keys: 'Ctrl/Cmd+=',
    display: { mac: '⌘=', other: 'Ctrl+=' },
    description: '放大终端字号',
  },
  zoomOut: {
    id: 'zoom-out',
    keys: 'Ctrl/Cmd+-',
    display: { mac: '⌘-', other: 'Ctrl+-' },
    description: '缩小终端字号',
  },
  zoomReset: {
    id: 'zoom-reset',
    keys: 'Ctrl/Cmd+0',
    display: { mac: '⌘0', other: 'Ctrl+0' },
    description: '重置终端字号',
  },
  openSettings: {
    id: 'open-settings',
    keys: 'Ctrl/Cmd+,',
    display: { mac: '⌘,', other: 'Ctrl+,' },
    description: '打开设置；在设置页内再次按下返回工作区',
  },
} as const satisfies Record<string, WorkspaceShortcut>;

export type WorkspaceShortcutKey = keyof typeof WORKSPACE_SHORTCUTS;

/** 已消费的快捷键在窗口捕获期拦下，终端不再根据键名猜测工作区是否处理。 */
export function shouldHandleTerminalKey(event: KeyboardEvent): boolean {
  return !event.defaultPrevented;
}

/** 返回当前平台应显示的快捷键文案。 */
export function getShortcutLabel(
  key: WorkspaceShortcutKey,
  isMac: boolean,
  preset: ShortcutPreset = 'default',
): string {
  if (!isMac) return WORKSPACE_SHORTCUTS[key].display.other;
  if (key === 'splitRight' || key === 'splitDown')
    return getSplitShortcuts(isMac, preset)[key].label;
  return WORKSPACE_SHORTCUTS[key].display.mac;
}
