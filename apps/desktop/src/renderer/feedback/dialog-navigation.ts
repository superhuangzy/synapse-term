import type { KeyboardEvent } from 'react';

import { isImeKey } from '../workspace/ime.js';

export function hasOverlayFocus(): boolean {
  return Boolean(
    document.activeElement?.closest(
      '[role="dialog"], [role="alertdialog"], [role="search"], [role="menu"]',
    ),
  );
}

/** 仅处理当前弹窗内的 Tab，不监听窗口或重定向用户主动移出的焦点。 */
export function cycleDialogFocus(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== 'Tab' || isImeKey(event.nativeEvent)) return;
  const dialog = event.currentTarget;
  const targets = [
    ...dialog.querySelectorAll<HTMLElement>('button, input, select, textarea, [tabindex="0"]'),
  ].filter(
    (target) =>
      target.tabIndex >= 0 &&
      !target.matches(':disabled, [type="hidden"]') &&
      !target.closest('[hidden], [inert]'),
  );
  event.preventDefault();
  const index = targets.findIndex((target) => target === event.target);
  if (targets.length === 0) {
    dialog.focus({ preventScroll: true });
  } else if (index < 0) {
    targets[event.shiftKey ? targets.length - 1 : 0]?.focus();
  } else {
    const next = (index + (event.shiftKey ? -1 : 1) + targets.length) % targets.length;
    targets[next]?.focus();
  }
}
