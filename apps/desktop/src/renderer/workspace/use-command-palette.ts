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
  close: (options?: { focusTerminal?: boolean }) => void;
  isOpen: boolean;
  items: CommandPaletteItem[];
  open: () => void;
}

/**
 * 命令面板状态：打开标记与按当前状态构建的命令注册表。
 * `close()` 默认归还终端焦点；执行模态命令时传入 `focusTerminal: false`，由目标弹窗接管。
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
  const [isOpen, setIsOpen] = useState(false);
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
    setIsOpen(true);
  }, []);

  const close = useCallback(
    (options?: { focusTerminal?: boolean }): void => {
      setIsOpen(false);
      if (options?.focusTerminal !== false) requestTerminalFocus();
    },
    [requestTerminalFocus],
  );

  return { close, isOpen, items, open };
}
