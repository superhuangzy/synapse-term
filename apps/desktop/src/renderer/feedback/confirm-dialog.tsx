/** 统一确认对话框：破坏性操作先确认，确认按钮 pending 与防连点 */
import { useId, useLayoutEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

import { isImeKey } from '../workspace/ime.js';
import { cycleDialogFocus } from './dialog-navigation.js';
import { PendingButton } from './pending-button.js';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  children?: ReactNode;
  confirmLabel: string;
  confirmDisabled?: boolean;
  cancelLabel?: string;
  onConfirm: () => Promise<unknown> | unknown;
  onCancel: () => void;
  pending?: boolean;
  danger?: boolean;
}

export function ConfirmDialog({
  open,
  title,
  description,
  children,
  confirmLabel,
  confirmDisabled = false,
  cancelLabel = '取消',
  onConfirm,
  onCancel,
  pending: externallyPending = false,
  danger = true,
}: ConfirmDialogProps): JSX.Element | null {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const descriptionId = useId();
  const confirming = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const pending = externallyPending || submitting;

  const confirm = async (): Promise<void> => {
    if (pending || confirmDisabled || confirming.current) return;
    confirming.current = true;
    setSubmitting(true);
    try {
      await onConfirm();
    } finally {
      confirming.current = false;
      setSubmitting(false);
    }
  };

  useLayoutEffect(() => {
    if (!open) return;
    const target = pending ? dialogRef.current : cancelRef.current;
    target?.focus({ preventScroll: true });
  }, [open, pending, confirmDisabled]);

  if (!open) return null;

  const dialog = (
    <div
      aria-describedby={descriptionId}
      aria-label="操作确认"
      aria-modal="true"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="alertdialog"
      ref={dialogRef}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (isImeKey(event.nativeEvent)) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          if (!pending) onCancel();
        } else {
          cycleDialogFocus(event);
        }
      }}
    >
      <div
        className="flex min-w-0 w-full max-w-sm flex-col rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl"
        style={{ maxHeight: '100%', overflowWrap: 'anywhere' }}
      >
        <div className="flex items-center justify-between border-b border-border/50 bg-background px-4 py-3 rounded-t-xl">
          <h2 className="text-sm font-semibold">{title}</h2>
          <button
            aria-label="关闭确认对话框"
            className="text-muted-foreground hover:text-foreground"
            disabled={pending}
            onClick={onCancel}
            type="button"
          >
            <X size={16} />
          </button>
        </div>
        <div
          id={descriptionId}
          className="px-4 py-4 text-[13px] leading-relaxed text-foreground/90"
        >
          {description}
        </div>
        {children}
        <div className="flex justify-end gap-2 rounded-b-xl border-t border-border bg-background px-4 py-3">
          <button
            ref={cancelRef}
            className="px-3 py-1.5 text-xs font-medium hover:bg-secondary rounded-lg transition-colors disabled:opacity-40"
            disabled={pending}
            onClick={onCancel}
            type="button"
          >
            {cancelLabel}
          </button>
          <PendingButton
            busyLabel="处理中…"
            disabled={confirmDisabled}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors disabled:opacity-40 ${
              danger
                ? 'bg-destructive text-foreground hover:bg-destructive/90'
                : 'bg-white text-black hover:bg-white/90'
            }`}
            onClick={confirm}
            pending={pending}
            type="button"
          >
            {confirmLabel}
          </PendingButton>
        </div>
      </div>
    </div>
  );
  return typeof document === 'undefined' ? dialog : createPortal(dialog, document.body);
}
