import { useEffect } from 'react';

import type { SessionSummary } from '../../preload/preload-api.js';
import type { ShortcutPreset } from '../../shared/contracts.js';
import { isImeKey } from './ime.js';
import { getSplitShortcuts } from './shortcuts.js';
import type { PaneFocusDirection } from './layout/pane-focus.js';
import type { PaneDirection } from './layout/pane-tree.js';
import type { ViewMode } from './types.js';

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
  useEffect(() => {
    const handleGlobalShortcuts = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || isImeKey(event) || hasBlockingModal) return;
      const mod = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
      const key = event.key.toLowerCase();
      const primary = mod && !event.altKey && !event.shiftKey;
      const escape = event.key === 'Escape';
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
      if (escape && isSearchOpen) {
        consume(event);
        closeSearch();
        return;
      }
      if (isEditableElement(event.target)) return;
      if (primary && key === 'f') {
        consume(event);
        openSearch();
        return;
      }

      if (mod && event.altKey && !event.shiftKey) {
        const direction =
          event.key === 'ArrowLeft'
            ? 'left'
            : event.key === 'ArrowRight'
              ? 'right'
              : event.key === 'ArrowUp'
                ? 'up'
                : event.key === 'ArrowDown'
                  ? 'down'
                  : undefined;
        if (direction !== undefined) {
          consume(event);
          onMovePaneFocus(direction);
          return;
        }
      }

      if (mod && !event.altKey) {
        const { splitRight, splitDown } = getSplitShortcuts(isMac, shortcutPreset);
        const right = key === splitRight.key && event.shiftKey === splitRight.shift;
        const down = key === splitDown.key && event.shiftKey === splitDown.shift;
        if (right || down) {
          consume(event);
          if (!event.repeat && !busy) onSplitPane(right ? 'row' : 'column');
          return;
        }
      }

      if (primary && key === 't') {
        consume(event);
        openNewSessionModal();
        return;
      }

      if (primary && key === 'w' && activeSession !== undefined) {
        consume(event);
        requestCloseConfirmation(activeSession);
        return;
      }

      if (event.ctrlKey && !event.metaKey && !event.altKey && event.key === 'Tab') {
        consume(event);
        if (sessions.length < 2) return;
        const currentIndex = sessions.findIndex((item) => item.id === activeSession?.id);
        const delta = event.shiftKey ? -1 : 1;
        const nextIndex = (currentIndex + delta + sessions.length) % sessions.length;
        const next = sessions[nextIndex];
        if (next !== undefined) selectSession(next.id);
        return;
      }

      if (primary && /^[1-9]$/.test(key)) {
        // 没有对应标签时也保留该快捷键，避免 Ctrl+4 等成为 Shell 控制字节。
        consume(event);
        const target = sessions[Number(key) - 1];
        if (target !== undefined) selectSession(target.id);
        return;
      }

      if ((primary && key === '=') || (mod && !event.altKey && key === '+')) {
        consume(event);
        zoomIn();
      } else if (primary && key === '-') {
        consume(event);
        zoomOut();
      } else if (primary && key === '0') {
        consume(event);
        resetFontSize();
      }
    };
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
