import { useEffect } from 'react';

import type { SessionSummary } from '../../preload/preload-api.js';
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

/**
 * 全局快捷键：设置往返、搜索、新建/关闭 Session、标签切换、字号与窗格操作。
 * 键位、`hasBlockingModal` 判定与事件注册方式保持 app.tsx 原实现。
 */
export function useWorkspaceShortcuts({
  activeSession,
  backToWorkspace,
  closeCommandPalette,
  closeSearch,
  dismissTransientPanels,
  hasBlockingModal,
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
  view,
  zoomIn,
  zoomOut,
}: {
  activeSession: SessionSummary | undefined;
  backToWorkspace: () => void;
  closeCommandPalette: () => void;
  closeSearch: () => void;
  dismissTransientPanels: () => void;
  hasBlockingModal: boolean;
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
  view: ViewMode;
  zoomIn: () => void;
  zoomOut: () => void;
}): void {
  useEffect(() => {
    const handleGlobalShortcuts = (event: KeyboardEvent): void => {
      const mod = isMac ? event.metaKey : event.ctrlKey;
      const key = event.key.toLowerCase();

      if (mod && event.shiftKey && !event.altKey && key === 'p') {
        event.preventDefault();
        event.stopPropagation();
        if (isCommandPaletteOpen) {
          closeCommandPalette();
        } else if (!hasBlockingModal) {
          openCommandPalette();
        }
        return;
      }

      // 面板打开时由组件处理方向键与 Enter；其他全局快捷键让位，避免叠加动作。
      if (isCommandPaletteOpen) {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          closeCommandPalette();
        }
        return;
      }

      if (mod && key === ',' && !hasBlockingModal) {
        event.preventDefault();
        if (view === 'settings') {
          backToWorkspace();
        } else {
          openSettings();
        }
        return;
      }

      if (view !== 'workspace') return;

      if ((event.ctrlKey || event.metaKey) && key === 'f' && !hasBlockingModal) {
        event.preventDefault();
        openSearch();
        return;
      }

      if (event.key === 'Escape') {
        if (isSearchOpen) {
          event.preventDefault();
          closeSearch();
          return;
        }
        if (document.activeElement?.closest('[role="menu"], .session-all-popover')) {
          document
            .querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')
            ?.focus({ preventScroll: true });
        }
        dismissTransientPanels();
        return;
      }

      if (hasBlockingModal || isEditableElement(event.target)) return;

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
          event.preventDefault();
          event.stopPropagation();
          onMovePaneFocus(direction);
          return;
        }
      }

      if (mod && event.shiftKey && !event.altKey && (key === 'd' || key === 'e')) {
        event.preventDefault();
        event.stopPropagation();
        onSplitPane(key === 'd' ? 'row' : 'column');
        return;
      }

      if (mod && key === 't' && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        openNewSessionModal();
        return;
      }

      if (mod && key === 'w' && !event.shiftKey && !event.altKey && activeSession !== undefined) {
        event.preventDefault();
        requestCloseConfirmation(activeSession);
        return;
      }

      if (event.ctrlKey && event.key === 'Tab' && sessions.length > 1) {
        event.preventDefault();
        const currentIndex = sessions.findIndex((item) => item.id === activeSession?.id);
        const delta = event.shiftKey ? -1 : 1;
        const nextIndex = (currentIndex + delta + sessions.length) % sessions.length;
        const next = sessions[nextIndex];
        if (next !== undefined) selectSession(next.id);
        return;
      }

      if (mod && !event.shiftKey && !event.altKey && event.key >= '1' && event.key <= '9') {
        const index = Number(event.key) - 1;
        const target = sessions[index];
        if (target !== undefined) {
          event.preventDefault();
          selectSession(target.id);
        }
        return;
      }

      if (mod && (event.key === '=' || event.key === '+')) {
        event.preventDefault();
        zoomIn();
        return;
      }

      if (mod && event.key === '-') {
        event.preventDefault();
        zoomOut();
        return;
      }

      if (mod && event.key === '0') {
        event.preventDefault();
        resetFontSize();
      }
    };
    window.addEventListener('keydown', handleGlobalShortcuts, true);
    return () => window.removeEventListener('keydown', handleGlobalShortcuts, true);
  }, [
    activeSession,
    backToWorkspace,
    closeCommandPalette,
    closeSearch,
    dismissTransientPanels,
    hasBlockingModal,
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
    view,
    zoomIn,
    zoomOut,
  ]);
}
