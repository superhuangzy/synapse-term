import { X, type LucideIcon } from 'lucide-react';
import type { JSX } from 'react';

export function DialogHeader({
  icon: Icon,
  title,
  closeLabel,
  onClose,
  disabled = false,
}: {
  icon: LucideIcon;
  title: string;
  closeLabel: string;
  onClose: () => void;
  disabled?: boolean;
}): JSX.Element {
  return (
    <header className="dialog-header">
      <Icon aria-hidden="true" size={18} />
      <h2>{title}</h2>
      <button
        aria-label={closeLabel}
        className="dialog-close"
        disabled={disabled}
        onClick={onClose}
        type="button"
      >
        <X aria-hidden="true" size={16} />
      </button>
    </header>
  );
}
