// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ConfirmDialog } from './confirm-dialog.js';

let root: Root;
let source: HTMLTextAreaElement;
const onCancel = vi.fn();
const onConfirm = vi.fn<() => Promise<void>>();

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  source = document.body.appendChild(document.createElement('textarea'));
  source.focus();
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => {
    root.render(
      <ConfirmDialog
        open
        title="关闭会话"
        description="将终止当前会话"
        confirmLabel="关闭终端"
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

async function press(key: string, shiftKey = false): Promise<void> {
  await act(async () => {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }),
    );
  });
}

it('打开时聚焦取消，Tab 与 Shift+Tab 不离开确认框，Escape 只取消', async () => {
  const dialog = document.querySelector('[role="alertdialog"]');
  const buttons = dialog?.querySelectorAll('button');
  expect(document.activeElement?.textContent).toBe('取消');
  buttons?.[2]?.focus();
  await press('Tab');
  expect(document.activeElement).toBe(buttons?.[0]);
  await press('Tab', true);
  expect(document.activeElement).toBe(buttons?.[2]);
  await press('Escape');
  expect(onCancel).toHaveBeenCalledOnce();
  expect(onConfirm).not.toHaveBeenCalled();
});

it('等待关闭结果时保持框内焦点、忙碌提示并阻止重复提交与取消', async () => {
  let complete!: () => void;
  const result = new Promise<void>((resolve) => {
    complete = resolve;
  });
  onConfirm.mockReturnValue(result);
  const dialog = document.querySelector('[role="alertdialog"]');
  const button = dialog?.querySelector<HTMLButtonElement>('[aria-busy]');
  if (!button) throw new Error('缺少确认按钮');
  await act(async () => button.click());
  expect(button.getAttribute('aria-busy')).toBe('true');
  expect(button.textContent).toContain('处理中');
  expect(dialog?.querySelector('button:enabled')).toBeNull();
  await act(async () => button.click());
  await press('Tab');
  await press('Escape');
  expect(dialog?.contains(document.activeElement)).toBe(true);
  expect(onCancel).not.toHaveBeenCalled();
  expect(onConfirm).toHaveBeenCalledOnce();
  await act(async () => complete());
  expect(button.disabled).toBe(false);
});
