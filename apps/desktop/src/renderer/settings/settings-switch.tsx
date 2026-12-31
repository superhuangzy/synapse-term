import type { JSX } from 'react';

export function SettingsSwitch({
  label,
  checked,
  disabled,
  onChange,
  descriptionId,
  hideLabel = false,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
  descriptionId?: string;
  hideLabel?: boolean;
}): JSX.Element {
  return (
    <label className="mcp-switch-control">
      <input
        aria-label={label}
        aria-describedby={descriptionId}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
      <span aria-hidden="true" className="mcp-switch-track">
        <span className="mcp-switch-thumb" />
      </span>
      {!hideLabel && <span className="mcp-switch-label">{label}</span>}
    </label>
  );
}
