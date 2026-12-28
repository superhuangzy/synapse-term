import { useCallback, useMemo, useState } from 'react';

import type { SessionSummary } from '../../preload/preload-api.js';
import type { ShortcutPreset } from '../../shared/contracts.js';
import {
  buildCommandPaletteItems,
  type CommandPaletteActions,
  type CommandPaletteItem,
} from './command-palette-items.js';
import type { ViewMode } from './types.js';

export interface CommandPaletteState {
  close: (options?: { restoreFocus?: boolean }) => void;
  isOpen: boolean;
  items: CommandPaletteItem[];
  open: () => void;
}

/**
 * 命令面板状态：打开标记与按当前状态构建的命令注册表。
 * 取消时恢复当前页面的操作焦点，执行命令时由目标操作接管。
 */
export function useCommandPalette({
  actions,
  activeSession,
  isMac,
  requestTerminalFocus,
  sessions,
  shortcutPreset,
  sharedSessionIds,
  view,
}: {
  actions: CommandPaletteActions;
  activeSession: SessionSummary | undefined;
  isMac: boolean;
  requestTerminalFocus: () => void;
  sessions: SessionSummary[];
  shortcutPreset: ShortcutPreset;
  sharedSessionIds: ReadonlySet<string>;
  view: ViewMode;
}): CommandPaletteState {
  const [focusOrigin, setFocusOrigin] = useState<Element | null>(null);
  const items = useMemo(
    () =>
      buildCommandPaletteItems({
        actions,
        activeSession,
        isMac,
        sessions,
        shortcutPreset,
        sharedSessionIds,
        view,
      }),
    [actions, activeSession, isMac, sessions, shortcutPreset, sharedSessionIds, view],
  );

  const open = useCallback((): void => {
    setFocusOrigin(document.activeElement ?? document.body);
  }, []);

  const close = useCallback(
    (options?: { restoreFocus?: boolean }): void => {
      setFocusOrigin(null);
      if (options?.restoreFocus === false) return;
      if (view === 'workspace' && sessions.length > 0) {
        requestTerminalFocus();
        return;
      }
      if (focusOrigin instanceof HTMLElement && focusOrigin !== document.body) {
        focusOrigin.focus();
        if (document.activeElement === focusOrigin) return;
      }
      const fallback =
        view === 'settings'
          ? 'button[aria-current="page"]'
          : 'button[aria-label="快速新建终端会话"]';
      document.querySelector<HTMLElement>(fallback)?.focus();
    },
    [focusOrigin, requestTerminalFocus, sessions.length, view],
  );

  return { close, isOpen: focusOrigin !== null, items, open };
}
