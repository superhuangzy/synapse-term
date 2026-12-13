import type { ITerminalOptions } from '@xterm/xterm';

import {
  DEFAULT_TERMINAL_APPEARANCE,
  type TerminalAppearance,
  type TerminalFontFamily,
} from '../../shared/contracts.js';

/** 内置字体枚举到 CSS 字体栈的映射；只影响本地渲染。 */
export const TERMINAL_FONT_STACKS: Record<TerminalFontFamily, string> = {
  'jetbrains-mono': '"JetBrains Mono", monospace',
  'system-mono': '"Cascadia Mono", "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace',
};

export const prototypeTerminalMetrics = {
  fontFamily: TERMINAL_FONT_STACKS[DEFAULT_TERMINAL_APPEARANCE.fontFamily],
  fontSize: DEFAULT_TERMINAL_APPEARANCE.fontSize,
  lineHeight: 1.625,
  padding: 20,
} as const;

/**
 * 用当前外观构建 xterm 选项。scrollback 只在创建终端时读取，之后修改设置
 * 不会改变已打开终端的历史上限。
 */
export function buildPrototypeTerminalOptions(appearance: TerminalAppearance): ITerminalOptions {
  return {
    cursorBlink: true,
    cursorStyle: appearance.cursorStyle,
    screenReaderMode: true,
    fontFamily: TERMINAL_FONT_STACKS[appearance.fontFamily],
    fontSize: appearance.fontSize,
    letterSpacing: 0,
    lineHeight: prototypeTerminalMetrics.lineHeight,
    scrollback: appearance.scrollback,
  };
}
