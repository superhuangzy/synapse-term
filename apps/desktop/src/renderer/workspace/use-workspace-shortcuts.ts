import { useLayoutEffect, useRef } from 'react';

import type { SessionSummary } from '../../preload/preload-api.js';
import type { ShortcutPreset } from '../../shared/contracts.js';
import { adjacentSession } from '../session-selection.js';
import { isImeKey } from './ime.js';
import { getSplitShortcuts } from './shortcuts.js';
import type { PaneFocusDirection } from './layout/pane-focus.js';
import type { PaneDirection } from './layout/pane-tree.js';
import type { ViewMode } from './types.js';

const paneDirections = new Map<string, PaneFocusDirection>([
  ['ArrowLeft', 'left'],
  ['ArrowRight', 'right'],
  ['ArrowUp', 'up'],
  ['ArrowDown', 'down'],
]);

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.classList.contains('xterm-helper-textarea')) return false;
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  );
}

function consume(event: KeyboardEvent): void {
  event.preventDefault();
  event.stopPropagation();
}

/** 由捕获阶段决定按键的唯一去向，未消费的事件交给当前控件或终端。 */
export function useWorkspaceShortcuts({
  activeSession,
  backToWorkspace,
  busy,
  closeCommandPalette,
  closeSearch,
  dismissTransientPanels,
  hasBlockingModal,
  isAllSessionsOpen,
  isSessionMenuOpen,
  isCommandPaletteOpen,
  isMac,
  isSearchOpen,
  onMovePaneFocus,
  onSplitPane,
  openCommandPalette,
  openNewSessionModal,
  openSearch,
  openSettings,
  requestCloseConfirmation,
  resetFontSize,
  selectSession,
  sessions,
  shortcutPreset,
  toggleAllSessions,
  view,
  zoomIn,
  zoomOut,
}: {
  activeSession: SessionSummary | undefined;
  backToWorkspace: () => void;
  busy: boolean;
  closeCommandPalette: () => void;
  closeSearch: () => void;
  dismissTransientPanels: () => void;
  hasBlockingModal: boolean;
  isAllSessionsOpen: boolean;
  isSessionMenuOpen: boolean;
  isCommandPaletteOpen: boolean;
  isMac: boolean;
  isSearchOpen: boolean;
  onMovePaneFocus: (direction: PaneFocusDirection) => void;
  onSplitPane: (direction: PaneDirection) => void;
  openCommandPalette: () => void;
  openNewSessionModal: () => void;
  openSearch: () => void;
  openSettings: () => void;
  requestCloseConfirmation: (session: SessionSummary) => void;
  resetFontSize: () => void;
  selectSession: (sessionId: string) => void;
  sessions: SessionSummary[];
  shortcutPreset: ShortcutPreset;
  toggleAllSessions: () => void;
  view: ViewMode;
  zoomIn: () => void;
  zoomOut: () => void;
}): void {
  const heldByUi = useRef({ Escape: false, Enter: false });
  // 弹层在布局阶段接焦，首个按键也要按同一版界面分派。
  useLayoutEffect(() => {
    const overlayOpen =
      hasBlockingModal || isCommandPaletteOpen || isSessionMenuOpen || isAllSessionsOpen;
    const handleGlobalShortcuts = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || isImeKey(event)) return;
      const escape = event.key === 'Escape';
      const inOverview =
        view === 'workspace' &&
        event.target instanceof HTMLElement &&
        event.target.closest('[data-session-overview]') !== null;
      if (event.key === 'Escape' || event.key === 'Enter') {
        // 弹层关闭或按钮激活会转移焦点，按住同一个键时不能把重复事件交给新目标。
        if (event.repeat && heldByUi.current[event.key]) return consume(event);
        heldByUi.current[event.key] =
          overlayOpen ||
          inOverview ||
          (escape
            ? view === 'workspace' && isSearchOpen
            : event.target instanceof HTMLButtonElement);
      }
      if (hasBlockingModal) return;
      const mod = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
      const key = event.key.toLowerCase();
      const primary = mod && !event.altKey && !event.shiftKey;
      const shifted = mod && event.shiftKey && !event.altKey;
      const paletteKey = shifted && key === 'p';
      const allSessionsKey = shifted && key === 'o';

      if (isCommandPaletteOpen) {
        if (escape || paletteKey) {
          consume(event);
          if (!event.repeat) closeCommandPalette();
        }
        return;
      }

      if (isSessionMenuOpen || isAllSessionsOpen) {
        if (escape || (isAllSessionsOpen && allSessionsKey)) {
          consume(event);
          if (event.repeat) return;
          dismissTransientPanels();
          const trigger =
            document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]') ??
            document.querySelector<HTMLElement>('button[aria-label="全部会话"]');
          trigger?.focus({ preventScroll: true });
        } else if (primary && key === 'w' && !isEditableElement(event.target)) {
          // 菜单目标可能并非活动 Session，不能让全局关闭键指向另一项。
          consume(event);
        }
        return;
      }

      if (paletteKey) {
        consume(event);
        if (!event.repeat) openCommandPalette();
        return;
      }

      if (primary && key === ',') {
        consume(event);
        if (!event.repeat) (view === 'settings' ? backToWorkspace : openSettings)();
        return;
      }

      if (view !== 'workspace') return;
      if (allSessionsKey) {
        consume(event);
        if (!event.repeat) toggleAllSessions();
        return;
      }
      if (inOverview) return;
      if (escape && isSearchOpen) {
        consume(event);
        closeSearch();
        return;
      }
      if (isEditableElement(event.target)) return;
      handleWorkspaceKey(event, key, mod);
    };

    const { splitRight, splitDown } = getSplitShortcuts(isMac, shortcutPreset);
    const primaryActions = new Map<string, () => void>([
      ['f', openSearch],
      ['t', openNewSessionModal],
      ['=', zoomIn],
      ['+', zoomIn],
      ['-', zoomOut],
      ['0', resetFontSize],
    ]);
    if (activeSession) primaryActions.set('w', () => requestCloseConfirmation(activeSession));

    function handleWorkspaceKey(event: KeyboardEvent, key: string, mod: boolean): void {
      // macOS 也使用 Ctrl+Tab 切换会话，先于平台修饰键判断。
      if (event.ctrlKey && !event.metaKey && !event.altKey && event.key === 'Tab') {
        consume(event);
        const next = adjacentSession(sessions, activeSession, event.shiftKey ? -1 : 1);
        if (next !== undefined) selectSession(next.id);
        return;
      }

      if (!mod) return;
      if (event.altKey) {
        const direction = paneDirections.get(event.key);
        if (!event.shiftKey && direction !== undefined) {
          consume(event);
          onMovePaneFocus(direction);
        }
        return;
      }

      const right = key === splitRight.key && event.shiftKey === splitRight.shift;
      const down = key === splitDown.key && event.shiftKey === splitDown.shift;
      if (right || down) {
        consume(event);
        if (!event.repeat && !busy) onSplitPane(right ? 'row' : 'column');
        return;
      }

      // 部分键盘布局需要 Shift 才能输入加号。
      if (event.shiftKey && key !== '+') return;
      if (/^[1-9]$/.test(key)) {
        // 没有对应标签时也保留该快捷键，避免 Ctrl+4 等成为 Shell 控制字节。
        consume(event);
        const target = sessions[Number(key) - 1];
        if (target !== undefined) selectSession(target.id);
        return;
      }

      const action = primaryActions.get(key);
      if (action) {
        consume(event);
        action();
      }
    }

    window.addEventListener('keydown', handleGlobalShortcuts, true);
    return () => window.removeEventListener('keydown', handleGlobalShortcuts, true);
  }, [
    activeSession,
    backToWorkspace,
    busy,
    closeCommandPalette,
    closeSearch,
    dismissTransientPanels,
    hasBlockingModal,
    isAllSessionsOpen,
    isSessionMenuOpen,
    isCommandPaletteOpen,
    isMac,
    isSearchOpen,
    onMovePaneFocus,
    onSplitPane,
    openCommandPalette,
    openNewSessionModal,
    openSearch,
    openSettings,
    requestCloseConfirmation,
    resetFontSize,
    selectSession,
    sessions,
    shortcutPreset,
    toggleAllSessions,
    view,
    zoomIn,
    zoomOut,
  ]);
}
