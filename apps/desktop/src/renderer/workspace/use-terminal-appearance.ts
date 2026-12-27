import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';

import type { DesktopApi } from '../../preload/preload-api.js';
import {
  DEFAULT_TERMINAL_APPEARANCE,
  TERMINAL_FONT_SIZE_MAX,
  TERMINAL_FONT_SIZE_MIN,
  type GeneralSettings,
  type ShortcutPreset,
  type TerminalAppearance,
} from '../../shared/contracts.js';

/** 缩放快捷键停止触发后，等待这么久再写入设置，避免连续按键放大 IPC 写入。 */
const PERSIST_DELAY_MS = 250;

export interface TerminalAppearanceWorkspace {
  appearance: TerminalAppearance;
  shortcutPreset: ShortcutPreset;
  /** 设置界面保存成功后以磁盘值为准同步外观。 */
  applyGeneralSettings: (settings: GeneralSettings, appearanceChanged: boolean) => void;
  resetFontSize: () => void;
  /** 命令面板使用的函数式字号更新，内部仍复用同一套边界与去抖持久化。 */
  setFontSize: Dispatch<SetStateAction<number>>;
  zoomIn: () => void;
  zoomOut: () => void;
}

/**
 * 终端外观状态：启动时读取通用设置，缩放时先更新本地字号再经受限 preload API 去抖持久化。
 * 保存失败只记录错误、不回滚本地缩放；下次加载以磁盘值为准。
 */
export function useTerminalAppearance(api: DesktopApi): TerminalAppearanceWorkspace {
  const [appearance, setAppearance] = useState<TerminalAppearance>(DEFAULT_TERMINAL_APPEARANCE);
  const [shortcutPreset, setShortcutPreset] = useState<ShortcutPreset>('default');
  const appearanceRef = useRef(appearance);
  appearanceRef.current = appearance;
  const persistTimerRef = useRef<number | undefined>(undefined);
  const startup = useRef<Promise<void>>(Promise.resolve());
  const applied = useRef(false);
  const persist = useCallback(() => {
    if (persistTimerRef.current === undefined) return;
    window.clearTimeout(persistTimerRef.current);
    persistTimerRef.current = undefined;
    void api.general
      .updateSettings({ terminalAppearance: appearanceRef.current })
      .catch((error: unknown) => {
        console.error('[terminal-appearance] 保存终端字号失败', error);
      });
  }, [api]);

  useEffect(() => {
    let disposed = false;
    applied.current = false;
    startup.current = api.general
      .getSettings()
      .then((settings) => {
        if (applied.current) return;
        const next =
          persistTimerRef.current === undefined
            ? settings.terminalAppearance
            : { ...settings.terminalAppearance, fontSize: appearanceRef.current.fontSize };
        appearanceRef.current = next;
        if (disposed) return;
        setAppearance(next);
        setShortcutPreset(settings.shortcutPreset ?? 'default');
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
      if (persistTimerRef.current !== undefined) void startup.current.then(persist);
    };
  }, [api, persist]);

  const applyFontSize = useCallback(
    (fontSize: number): void => {
      const current = appearanceRef.current;
      const nextSize = Math.min(TERMINAL_FONT_SIZE_MAX, Math.max(TERMINAL_FONT_SIZE_MIN, fontSize));
      if (nextSize === current.fontSize) return;
      const next: TerminalAppearance = { ...current, fontSize: nextSize };
      appearanceRef.current = next;
      setAppearance(next);
      if (persistTimerRef.current !== undefined) window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = window.setTimeout(() => {
        void startup.current.then(persist);
      }, PERSIST_DELAY_MS);
    },
    [persist],
  );

  const zoomIn = useCallback((): void => {
    applyFontSize(appearanceRef.current.fontSize + 1);
  }, [applyFontSize]);

  const zoomOut = useCallback((): void => {
    applyFontSize(appearanceRef.current.fontSize - 1);
  }, [applyFontSize]);

  const resetFontSize = useCallback((): void => {
    applyFontSize(DEFAULT_TERMINAL_APPEARANCE.fontSize);
  }, [applyFontSize]);

  const setFontSize = useCallback<Dispatch<SetStateAction<number>>>(
    (updater) => {
      const current = appearanceRef.current.fontSize;
      applyFontSize(typeof updater === 'function' ? updater(current) : updater);
    },
    [applyFontSize],
  );

  const applyGeneralSettings = useCallback(
    (settings: GeneralSettings, appearanceChanged: boolean): void => {
      applied.current = true;
      setShortcutPreset(settings.shortcutPreset ?? 'default');
      if (!appearanceChanged && persistTimerRef.current !== undefined) {
        const next = { ...settings.terminalAppearance, fontSize: appearanceRef.current.fontSize };
        appearanceRef.current = next;
        setAppearance(next);
        return;
      }
      if (persistTimerRef.current !== undefined) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = undefined;
      }
      appearanceRef.current = settings.terminalAppearance;
      setAppearance(settings.terminalAppearance);
    },
    [],
  );

  return {
    appearance,
    shortcutPreset,
    applyGeneralSettings,
    resetFontSize,
    setFontSize,
    zoomIn,
    zoomOut,
  };
}
