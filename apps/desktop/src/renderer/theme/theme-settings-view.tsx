import { AlertTriangle, Check, ChevronRight, Moon, RotateCcw, Sun, Terminal } from 'lucide-react';
import { useEffect, useId, useState, type JSX } from 'react';

import {
  DEFAULT_TERMINAL_APPEARANCE,
  HEX_COLOR_PATTERN,
  type CustomThemePalette,
  type TerminalAppearance,
  type TerminalTextPalette,
  type ThemeMode,
} from '../../shared/contracts.js';
import { SettingsSwitch } from '../settings/settings-switch.js';
import { TERMINAL_FONT_STACKS } from '../terminal/prototype-terminal.js';
import {
  applyTerminalTextEdit,
  ANSI_TEXT_FIELDS,
  buildXtermTheme,
  getCustomThemeContrastIssues,
  resetCustomCoreColors,
  resolveTerminalTextPalette,
  SCHEME_CORE_PALETTES,
  setCustomThemeEnabled,
} from './theme-palette.js';
import './theme-settings-view.css';

const MODES: Array<{ value: ThemeMode; label: string }> = [
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
  { value: 'system', label: '跟随系统' },
];

function ThemeThumbnail({ mode }: { mode: ThemeMode }): JSX.Element {
  const sample = (
    <svg viewBox="0 0 116 70" fill="none" strokeLinecap="round" strokeWidth="3">
      <path d="M0 16H116V0H0Z" fill="currentColor" opacity="0.07" />
      <circle cx="8" cy="8" r="2.4" fill="#f87171" />
      <circle cx="16" cy="8" r="2.4" fill="#fbbf24" />
      <circle cx="24" cy="8" r="2.4" fill="#34d399" />
      <path d="M39 8h23" stroke="currentColor" opacity="0.45" />
      <path d="M0 16H116M67 16V70" stroke="currentColor" strokeWidth="1" opacity="0.15" />
      <path
        d="m9 25 3 3-3 3m0 20 3 3-3 3m66-32 3 3-3 3"
        stroke="var(--sample-prompt)"
        strokeWidth="2"
      />
      <path d="M18 28h12m7 0h18M84 28h16M75 46h20" stroke="var(--sample-command)" />
      <path d="M10 38h34M10 45h12m7 0h23M75 38h31M75 54h12" stroke="currentColor" opacity="0.45" />
      <rect x="18" y="51" width="4" height="7" fill="currentColor" />
    </svg>
  );
  return (
    <span className="theme-thumbnail" aria-hidden="true">
      <span className={mode === 'dark' ? 'is-dark' : ''}>{sample}</span>
      {mode === 'system' && <span className="is-dark">{sample}</span>}
    </span>
  );
}

const COLOR_FIELDS: Array<{
  key: keyof Pick<CustomThemePalette, 'background' | 'foreground' | 'accent'>;
  label: string;
}> = [
  { key: 'background', label: '背景色' },
  { key: 'foreground', label: '前景色' },
  { key: 'accent', label: '强调色' },
];

const ANSI_LABELS: Record<keyof TerminalTextPalette, string> = {
  black: '黑',
  red: '红',
  green: '绿',
  yellow: '黄',
  blue: '蓝',
  magenta: '品红',
  cyan: '青',
  white: '白',
  brightBlack: '亮黑',
  brightRed: '亮红',
  brightGreen: '亮绿',
  brightYellow: '亮黄',
  brightBlue: '亮蓝',
  brightMagenta: '亮品红',
  brightCyan: '亮青',
  brightWhite: '亮白',
};

// 0-15 color-slot number for each ANSI field so the settings rows can be
// correlated with the numbered color sample printed by the Mock terminal.
const ANSI_SLOTS: Record<keyof TerminalTextPalette, number> = {
  black: 0,
  red: 1,
  green: 2,
  yellow: 3,
  blue: 4,
  magenta: 5,
  cyan: 6,
  white: 7,
  brightBlack: 8,
  brightRed: 9,
  brightGreen: 10,
  brightYellow: 11,
  brightBlue: 12,
  brightMagenta: 13,
  brightCyan: 14,
  brightWhite: 15,
};

const CONTRAST_ISSUE_LABELS = {
  'background-foreground': '背景色与前景色',
  'accent-foreground': '强调色与前景色',
  'accent-background': '强调色与背景色',
} as const;

function ColorRow({
  label,
  slot,
  value,
  busy,
  enabled,
  onChange,
}: {
  label: string;
  slot?: number;
  value: string;
  busy: boolean;
  enabled: boolean;
  onChange: (value: string) => void;
}): JSX.Element {
  const id = useId();
  const name = slot === undefined ? label : `终端文字 ${label}`;
  const [draft, setDraft] = useState(value);
  const disabled = busy || !enabled;
  // 切换配色来源时丢弃未保存的草稿，保存过程中的临时禁用则保留。
  useEffect(() => setDraft(value), [value, enabled]);
  const edit = (next: string): void => {
    setDraft(next);
    if (HEX_COLOR_PATTERN.test(next)) onChange(next);
  };
  return (
    <div className="theme-color-row">
      <label className="theme-color-label" htmlFor={id}>
        {slot !== undefined && <span className="theme-color-slot">{slot}</span>}
        {label}
      </label>
      <div className="theme-color-control">
        <input
          id={id}
          aria-label={`${name} 输入`}
          className="theme-color-input"
          disabled={disabled}
          onBlur={() => {
            if (!HEX_COLOR_PATTERN.test(draft)) setDraft(value);
          }}
          onChange={(event) => edit(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && draft !== value) edit(draft);
          }}
          spellCheck={false}
          type="text"
          value={draft}
        />
        <input
          aria-label={`${name} 选择器`}
          className="theme-color-swatch"
          disabled={disabled}
          onChange={(event) => edit(event.target.value)}
          type="color"
          value={value}
        />
      </div>
    </div>
  );
}

export interface ThemeSettingsViewProps {
  busy: boolean;
  scheme: 'light' | 'dark';
  settings: {
    themeMode: ThemeMode;
    customTheme: CustomThemePalette;
    terminalAppearance?: TerminalAppearance;
  };
  onSetMode: (mode: ThemeMode) => void;
  onSetCustomTheme: (palette: CustomThemePalette) => void;
}

export function ThemeSettingsView({
  busy,
  scheme,
  settings,
  onSetMode,
  onSetCustomTheme,
}: ThemeSettingsViewProps): JSX.Element {
  const updateTerminalColor = (key: keyof TerminalTextPalette, value: string): void => {
    const result = applyTerminalTextEdit(settings.customTheme.terminalText, scheme, key, value);
    if (result.applied) {
      onSetCustomTheme({ ...settings.customTheme, terminalText: result.terminalText });
    }
  };

  const resetTerminalText = (): void => {
    onSetCustomTheme({ ...settings.customTheme, terminalText: undefined });
  };

  const resetCoreColors = (): void => {
    onSetCustomTheme(resetCustomCoreColors(settings.customTheme, scheme));
  };

  const terminalText = settings.customTheme.terminalText;
  const { fontFamily, fontSize, cursorStyle } =
    settings.terminalAppearance ?? DEFAULT_TERMINAL_APPEARANCE;
  const canEdit = !busy && settings.customTheme.enabled;
  const contrastIssues = settings.customTheme.enabled
    ? getCustomThemeContrastIssues(settings.customTheme)
    : [];
  const theme = {
    mode: settings.themeMode,
    scheme,
    customTheme: settings.customTheme,
  };
  const preview = buildXtermTheme(theme);
  const ansi = resolveTerminalTextPalette(theme);

  return (
    <section
      aria-labelledby="theme-settings-title"
      className="theme-settings-card"
      data-testid="theme-settings-section"
    >
      <div className="settings-page-heading">
        <h2 id="theme-settings-title">外观</h2>
        <span className="theme-scheme">
          {scheme === 'light' ? (
            <Sun size={15} aria-hidden="true" />
          ) : (
            <Moon size={15} aria-hidden="true" />
          )}
          当前为{scheme === 'light' ? '浅色' : '深色'}
        </span>
      </div>
      <div className="theme-overview">
        <div className="settings-group theme-mode-heading">
          <h3 id="theme-mode-label">主题模式</h3>
          <div aria-labelledby="theme-mode-label" className="theme-mode-options" role="radiogroup">
            {MODES.map((mode) => (
              <label className="theme-mode-option" key={mode.value}>
                <input
                  aria-label={mode.label}
                  checked={settings.themeMode === mode.value}
                  disabled={busy}
                  name="theme-mode"
                  onChange={() => onSetMode(mode.value)}
                  type="radio"
                  value={mode.value}
                />
                <ThemeThumbnail mode={mode.value} />
                <span>{mode.label}</span>
                {settings.themeMode === mode.value && (
                  <Check
                    aria-hidden="true"
                    className="theme-mode-check"
                    size={20}
                    strokeWidth={3}
                  />
                )}
              </label>
            ))}
          </div>
        </div>

        <figure
          className="theme-preview"
          aria-label="终端配色预览"
          style={{ background: preview.background, color: preview.foreground }}
        >
          <figcaption>
            <Terminal aria-hidden="true" size={16} />
            终端预览
            <span>
              {fontFamily === 'system-mono' ? '系统等宽' : 'JetBrains Mono'} · {fontSize}px
            </span>
          </figcaption>
          <pre style={{ fontFamily: TERMINAL_FONT_STACKS[fontFamily], fontSize }}>
            <span style={{ color: preview.blue }}>~/synapse-term</span>{' '}
            <span style={{ color: preview.green }}>❯</span>
            {' git status -s\n'}
            <span style={{ color: preview.red }}> M</span>
            {' src/app.ts\n'}
            <span style={{ color: preview.green }}>❯ </span>
            <span
              className="theme-preview-cursor"
              data-style={cursorStyle}
              style={{ background: preview.cursor }}
              aria-hidden="true"
            />
          </pre>
          <div className="theme-preview-swatches" aria-hidden="true">
            {ANSI_TEXT_FIELDS.map((key) => (
              <span key={key} style={{ background: preview[key] }} />
            ))}
          </div>
        </figure>
      </div>

      <div className="settings-group theme-custom-block">
        <div className="settings-group-heading">
          <h3>自定义核心配色</h3>
          <div className="theme-custom-actions">
            <button
              aria-label="重置核心配色"
              className="theme-terminal-reset"
              disabled={!canEdit}
              onClick={resetCoreColors}
              title="重置核心配色"
              type="button"
            >
              <RotateCcw aria-hidden="true" size={13} />
              重置
            </button>
            <SettingsSwitch
              label="启用自定义配色"
              checked={settings.customTheme.enabled}
              disabled={busy}
              hideLabel
              onChange={(checked) =>
                onSetCustomTheme(setCustomThemeEnabled(settings.customTheme, checked, scheme))
              }
            />
          </div>
        </div>

        <div className="theme-color-fields">
          {COLOR_FIELDS.map((field) => {
            const displayedValue = settings.customTheme.enabled
              ? settings.customTheme[field.key]
              : SCHEME_CORE_PALETTES[scheme][field.key];
            return (
              <ColorRow
                key={field.key}
                label={field.label}
                value={displayedValue}
                busy={busy}
                enabled={settings.customTheme.enabled}
                onChange={(value) =>
                  onSetCustomTheme({ ...settings.customTheme, [field.key]: value })
                }
              />
            );
          })}
        </div>

        {contrastIssues.length > 0 && (
          <div aria-live="polite" className="theme-contrast-warning" role="alert">
            <AlertTriangle aria-hidden="true" size={16} />
            <div>
              <strong>自定义配色对比度不足</strong>
              <p>
                已保留配色，当前界面将使用安全文字色。请调整
                {contrastIssues.map((issue) => CONTRAST_ISSUE_LABELS[issue.pair]).join('、')}。
              </p>
            </div>
          </div>
        )}

        <details className="theme-terminal-details">
          <summary>
            <ChevronRight aria-hidden="true" size={16} />
            <span>终端文字配色</span>
            <span className="theme-terminal-count">16 色</span>
          </summary>
          {terminalText !== undefined && (
            <div className="theme-terminal-heading">
              <button
                aria-label="恢复默认终端文字配色"
                className="theme-terminal-reset"
                disabled={!canEdit}
                onClick={resetTerminalText}
                type="button"
                title="恢复默认终端文字配色"
              >
                <RotateCcw aria-hidden="true" size={13} />
                恢复默认
              </button>
            </div>
          )}

          <div className="theme-color-grid">
            {ANSI_TEXT_FIELDS.map((key) => (
              <ColorRow
                key={key}
                label={ANSI_LABELS[key]}
                slot={ANSI_SLOTS[key]}
                value={ansi[key]}
                busy={busy}
                enabled={settings.customTheme.enabled}
                onChange={(value) => updateTerminalColor(key, value)}
              />
            ))}
          </div>
        </details>
      </div>
    </section>
  );
}
