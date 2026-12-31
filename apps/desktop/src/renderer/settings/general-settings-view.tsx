import { Keyboard, SquareTerminal } from 'lucide-react';
import type { JSX } from 'react';

import type { GeneralSettings, ShortcutPreset } from '../../shared/contracts.js';
import { getShortcutLabel } from '../workspace/shortcuts.js';
import { SettingsSwitch } from './settings-switch.js';

export function GeneralSettingsView({
  busy,
  onToggleHideProbeEcho,
  settings,
}: {
  busy: boolean;
  onToggleHideProbeEcho: (hide: boolean) => void;
  settings: Pick<GeneralSettings, 'hideCompletionProbeEcho'>;
}): JSX.Element {
  return (
    <section
      aria-labelledby="general-settings-title"
      className="settings-group general-settings-section"
      data-testid="general-settings-section"
    >
      <div className="settings-group-heading">
        <h2 id="general-settings-title">
          <SquareTerminal size={18} aria-hidden="true" />
          终端显示
        </h2>
        <SettingsSwitch
          label="隐藏自动 Probe 回显"
          descriptionId="probe-echo-description"
          checked={settings.hideCompletionProbeEcho}
          disabled={busy}
          onChange={onToggleHideProbeEcho}
        />
      </div>
      <p className="general-settings-safety-note" id="probe-echo-description">
        仅控制本地终端 UI 是否显示 Synapse Term 自动 Probe 的回显。Probe 仍会写入当前 PTY，
        关闭隐藏不会阻止目标 Shell、SSH 或远程服务器记录 Probe。
      </p>
    </section>
  );
}

export function SplitShortcutSettings({
  busy,
  preset,
  onChange,
}: {
  busy: boolean;
  preset: ShortcutPreset;
  onChange: (preset: ShortcutPreset) => void;
}): JSX.Element {
  return (
    <section className="settings-group general-settings-section" aria-labelledby="split-keys-title">
      <div className="settings-group-heading">
        <h2 id="split-keys-title">
          <Keyboard size={18} aria-hidden="true" />
          分屏快捷键
        </h2>
        <SettingsSwitch
          label="使用 iTerm2 分屏快捷键"
          descriptionId="split-keys-description"
          checked={preset === 'iterm2'}
          disabled={busy}
          onChange={(checked) => onChange(checked ? 'iterm2' : 'default')}
        />
      </div>
      <p className="general-settings-safety-note" id="split-keys-description">
        向右拆分 {getShortcutLabel('splitRight', true, preset)}，向下拆分{' '}
        {getShortcutLabel('splitDown', true, preset)}。其他快捷键保持不变。
      </p>
    </section>
  );
}
