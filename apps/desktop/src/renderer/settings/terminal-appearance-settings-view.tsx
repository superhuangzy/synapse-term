import { useEffect, useState, type JSX } from 'react';

import {
  TERMINAL_FONT_SIZE_MAX,
  TERMINAL_FONT_SIZE_MIN,
  TERMINAL_SCROLLBACK_MAX,
  TERMINAL_SCROLLBACK_MIN,
  type GeneralSettings,
  type TerminalAppearance,
  type TerminalCursorStyle,
  type TerminalFontFamily,
} from '../../shared/contracts.js';

const FONT_FAMILIES: ReadonlyArray<{ value: TerminalFontFamily; label: string }> = [
  { value: 'jetbrains-mono', label: 'JetBrains Mono（内置）' },
  { value: 'system-mono', label: '系统等宽字体' },
];

const CURSOR_STYLES: ReadonlyArray<{ value: TerminalCursorStyle; label: string }> = [
  { value: 'block', label: '方块' },
  { value: 'underline', label: '下划线' },
  { value: 'bar', label: '竖线' },
];

export interface TerminalAppearanceSettingsViewProps {
  busy: boolean;
  settings: GeneralSettings;
  onChange: (appearance: TerminalAppearance) => void;
}

/**
 * 终端外观设置区块：只编辑本地渲染偏好，保存由 SettingsWorkspace 经 preload API 统一处理。
 * 保存失败时保留本地草稿，避免控件静默回退到旧值。
 */
export function TerminalAppearanceSettingsView({
  busy,
  settings,
  onChange,
}: TerminalAppearanceSettingsViewProps): JSX.Element {
  const [draft, setDraft] = useState<TerminalAppearance>(settings.terminalAppearance);
  const [fontSizeText, setFontSizeText] = useState(String(settings.terminalAppearance.fontSize));
  const [scrollbackText, setScrollbackText] = useState(
    String(settings.terminalAppearance.scrollback),
  );

  useEffect(() => {
    setDraft(settings.terminalAppearance);
    setFontSizeText(String(settings.terminalAppearance.fontSize));
    setScrollbackText(String(settings.terminalAppearance.scrollback));
  }, [settings.terminalAppearance]);

  const commit = (next: TerminalAppearance): void => {
    setDraft(next);
    onChange(next);
  };

  const changeFontSize = (text: string): void => {
    setFontSizeText(text);
    const parsed = Number(text);
    if (
      !Number.isInteger(parsed) ||
      parsed < TERMINAL_FONT_SIZE_MIN ||
      parsed > TERMINAL_FONT_SIZE_MAX ||
      parsed === draft.fontSize
    ) {
      return;
    }
    commit({ ...draft, fontSize: parsed });
  };

  const changeScrollback = (text: string): void => {
    setScrollbackText(text);
    const parsed = Number(text);
    if (
      !Number.isInteger(parsed) ||
      parsed < TERMINAL_SCROLLBACK_MIN ||
      parsed > TERMINAL_SCROLLBACK_MAX ||
      parsed === draft.scrollback
    ) {
      return;
    }
    commit({ ...draft, scrollback: parsed });
  };

  return (
    <section
      aria-labelledby="terminal-appearance-title"
      className="mcp-settings-card terminal-appearance-card"
      data-testid="terminal-appearance-section"
    >
      <div className="settings-page-heading">
        <h2 id="terminal-appearance-title">终端外观</h2>
      </div>
      <p className="terminal-appearance-note">
        只影响本地终端的渲染方式，不改变 Session、PTY、Sharing 或输出脱敏。
      </p>
      <div className="terminal-appearance-grid">
        <label className="terminal-appearance-field">
          <span>字号</span>
          <input
            aria-label="终端字号"
            disabled={busy}
            max={TERMINAL_FONT_SIZE_MAX}
            min={TERMINAL_FONT_SIZE_MIN}
            onChange={(event) => changeFontSize(event.target.value)}
            step={1}
            type="number"
            value={fontSizeText}
          />
          <span className="terminal-appearance-hint">
            范围 {TERMINAL_FONT_SIZE_MIN}–{TERMINAL_FONT_SIZE_MAX}，默认 14；已打开的终端立即生效。
          </span>
        </label>
        <label className="terminal-appearance-field">
          <span>字体</span>
          <select
            aria-label="终端字体"
            disabled={busy}
            onChange={(event) =>
              commit({ ...draft, fontFamily: event.target.value as TerminalFontFamily })
            }
            value={draft.fontFamily}
          >
            {FONT_FAMILIES.map((family) => (
              <option key={family.value} value={family.value}>
                {family.label}
              </option>
            ))}
          </select>
          <span className="terminal-appearance-hint">仅提供随应用打包的字体与系统等宽回退栈。</span>
        </label>
        <label className="terminal-appearance-field">
          <span>光标样式</span>
          <select
            aria-label="光标样式"
            disabled={busy}
            onChange={(event) =>
              commit({ ...draft, cursorStyle: event.target.value as TerminalCursorStyle })
            }
            value={draft.cursorStyle}
          >
            {CURSOR_STYLES.map((style) => (
              <option key={style.value} value={style.value}>
                {style.label}
              </option>
            ))}
          </select>
          <span className="terminal-appearance-hint">已打开的终端立即生效。</span>
        </label>
        <label className="terminal-appearance-field">
          <span>Scrollback 上限</span>
          <input
            aria-label="Scrollback 上限"
            disabled={busy}
            max={TERMINAL_SCROLLBACK_MAX}
            min={TERMINAL_SCROLLBACK_MIN}
            onChange={(event) => changeScrollback(event.target.value)}
            step={1_000}
            type="number"
            value={scrollbackText}
          />
          <span className="terminal-appearance-hint">
            范围 {TERMINAL_SCROLLBACK_MIN.toLocaleString('en-US')}–
            {TERMINAL_SCROLLBACK_MAX.toLocaleString('en-US')} 行，默认 10,000；仅对新建终端生效，
            已打开的终端保持原上限。
          </span>
        </label>
      </div>
    </section>
  );
}
