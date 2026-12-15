// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';

import { CommandPalette } from './command-palette.js';

it('合成时选词、确认和取消均留给输入法，下一次独立回车才执行一次', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const onClose = vi.fn();
  const onRun = vi.fn();
  const items = ['新建', '设置'].map((label) => ({
    id: label,
    label,
    enabled: true,
    keywords: [],
    run: vi.fn(),
  }));
  try {
    await act(async () => {
      root.render(<CommandPalette items={items} onClose={onClose} onRun={onRun} />);
    });
    const input = host.querySelector('input');
    if (input === null) throw new Error('缺少命令输入框');
    const press = async (key: string, init: KeyboardEventInit): Promise<KeyboardEvent> => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
      await act(async () => {
        input.dispatchEvent(event);
      });
      return event;
    };
    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    for (const key of ['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Process']) {
      expect((await press(key, { isComposing: true })).defaultPrevented).toBe(false);
      expect(host.querySelector('[aria-selected="true"]')?.textContent).toBe('新建');
    }
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    expect((await press('Enter', { keyCode: 229 })).defaultPrevented).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    expect(onRun).not.toHaveBeenCalled();
    await press('Enter', {});
    expect(onRun).toHaveBeenCalledExactlyOnceWith(items[0]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
