import { useEffect, useState } from 'react';

import type { ThemeState } from '../../preload/preload-api.js';
import type { DesktopApi } from '../../preload/preload-api.js';
import { applyThemeToDocument } from '../theme/theme-palette.js';

/**
 * 主题状态：订阅先于读取注册，读取失败保持 undefined；应用主题的副作用单独跟随状态变化。
 * 拆分自 app.tsx，effect 注册顺序与依赖数组保持原样。
 */
export function useThemeState(api: DesktopApi): ThemeState | undefined {
  const [themeState, setThemeState] = useState<ThemeState | undefined>(undefined);

  useEffect(() => {
    let initial = true;
    const unsubscribe = api.theme.onChanged((value) => {
      initial = false;
      setThemeState(value);
    });
    void api.theme
      .getState()
      .then((value) => {
        if (initial) setThemeState(value);
      })
      .catch(() => undefined);
    return () => {
      initial = false;
      unsubscribe();
    };
  }, [api]);

  useEffect(() => {
    if (themeState === undefined) return;
    applyThemeToDocument(themeState);
  }, [themeState]);

  return themeState;
}
