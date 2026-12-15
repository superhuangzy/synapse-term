// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';

import { ApprovalCard } from './approval-card.js';

it('卡片内双向导航不会将按键送回终端、触发决定或阻止用户主动移焦', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const terminal = document.body.appendChild(document.createElement('textarea'));
  const write = vi.fn();
  terminal.addEventListener('keydown', write);
  terminal.focus();
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const onDecide = vi.fn();
  const tab = (shiftKey = false): void => {
    const event = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey,
      bubbles: true,
      cancelable: true,
    });
    document.activeElement?.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  };
  try {
    await act(async () => {
      root.render(
        <ApprovalCard
          request={{
            id: 'one',
            sessionId: 'active',
            risk: 'unknown',
            command: 'example',
            reasons: [],
          }}
          onDecide={onDecide}
        />,
      );
    });
    const card = host.querySelector('section');
    const buttons = host.querySelectorAll('button');
    expect(document.activeElement).toBe(card);
    tab(true);
    expect(document.activeElement).toBe(buttons[2]);
    tab();
    expect(document.activeElement).toBe(buttons[0]);
    tab(true);
    expect(document.activeElement).toBe(buttons[2]);
    tab();
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'x', bubbles: true }),
    );
    expect(write).not.toHaveBeenCalled();
    expect(onDecide).not.toHaveBeenCalled();
    terminal.focus();
    terminal.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
    expect(write).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(terminal);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    terminal.remove();
    vi.unstubAllGlobals();
  }
});
