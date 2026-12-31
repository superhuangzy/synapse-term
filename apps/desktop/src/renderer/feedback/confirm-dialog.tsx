/** 统一确认对话框：破坏性操作先确认，确认按钮 pending 与防连点 */
import { useId, useLayoutEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CircleHelp, TriangleAlert } from 'lucide-react';

import { isImeKey } from '../workspace/ime.js';
import { DialogHeader } from './dialog-header.js';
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
      className="dialog-backdrop confirm-backdrop"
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
      <div className={danger ? 'dialog-panel is-danger' : 'dialog-panel'}>
        <DialogHeader
          closeLabel="关闭确认对话框"
          disabled={pending}
          icon={danger ? TriangleAlert : CircleHelp}
          onClose={onCancel}
          title={title}
        />
        <div id={descriptionId} className="dialog-body">
          {description}
        </div>
        {children}
        <div className="dialog-actions">
          <button ref={cancelRef} disabled={pending} onClick={onCancel} type="button">
            {cancelLabel}
          </button>
          <PendingButton
            busyLabel="处理中…"
            disabled={confirmDisabled}
            className={danger ? 'is-danger' : 'is-primary'}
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
