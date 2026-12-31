// @vitest-environment jsdom
import { SearchAddon } from '@xterm/addon-search';
import { act, type JSX } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import type { DesktopApi } from '../preload/preload-api.js';
import { createMockDesktopApi } from './mock-api.js';

let App: () => JSX.Element;

beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => new EventTarget());
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  ({ App } = await import('./app.js'));
}, 20_000);

let root: Root;
let api: DesktopApi;

function element(selector: string): HTMLElement {
  const node = document.querySelector<HTMLElement>(selector);
  if (!node) throw new Error(`找不到 ${selector}`);
  return node;
}

async function press(
  target: EventTarget,
  key: string,
  options: KeyboardEventInit = {},
): Promise<void> {
  await act(async () => {
    target.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, ...options }),
    );
  });
}

async function compose(input: HTMLElement): Promise<void> {
  await act(async () => {
    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
  });
  for (const key of ['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Process']) {
    await press(input, key, { isComposing: true });
    expect(input.isConnected, key).toBe(true);
  }
  const form = input.closest('form');
  await act(async () => {
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
  });
  await press(input, 'Escape', { keyCode: 229 });
  expect(input.isConnected).toBe(true);
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', () =>
    Object.assign(new EventTarget(), { addListener: vi.fn(), removeListener: vi.fn() }),
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  Element.prototype.scrollIntoView = vi.fn();
  window.history.replaceState(null, '', '/?sessions=3');
  api = createMockDesktopApi();
  window.synapseTerm = api;
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => root.render(<App />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  delete window.synapseTerm;
  window.history.replaceState(null, '', '/');
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  ['t', false, '新建终端会话'],
  ['o', true, '全部会话'],
  ['p', true, '命令面板'],
] as const)('在 %s 弹层内循环 Tab 焦点', async (key, shiftKey, label) => {
  await press(window, key, { ctrlKey: true, shiftKey });
  const dialog = element('[role="dialog"][aria-label="' + label + '"]');
  const first = element('[role="dialog"] input');
  expect(document.activeElement).toBe(first);
  for (const backwards of [true, false]) {
    const event = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: backwards,
      bubbles: true,
      cancelable: true,
    });
    await act(async () => {
      document.activeElement?.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    expect(dialog.contains(document.activeElement)).toBe(true);
  }
  expect(document.activeElement).toBe(first);
});

it('关闭非活动标签后归还终端焦点，运行错误获取并释放焦点', async () => {
  await chooseFromMenu(1, '关闭当前');
  await act(async () => buttonWithText('[role="alertdialog"] button', '关闭终端').click());
  expect(document.activeElement).toBe(element('.xterm-helper-textarea'));
  vi.spyOn(api.sessions, 'close').mockRejectedValue(new Error('关闭超时'));
  await chooseFromMenu(1, '关闭当前');
  await act(async () => buttonWithText('[role="alertdialog"] button', '关闭终端').click());
  const dialog = element('[aria-label="运行错误"]');
  expect(dialog.contains(document.activeElement)).toBe(true);
  await press(document.activeElement!, 'Escape');
  expect(dialog.isConnected).toBe(false);
  expect(document.activeElement).toBe(element('.xterm-helper-textarea'));
});

it('关闭失败保留隐藏会话的新输出提示，重新打开工作区清除旧提示', async () => {
  const selector = 'button[aria-label="全部会话"]';
  const originalTitle = element(selector).title;
  vi.spyOn(api.sessions, 'close').mockRejectedValueOnce(new Error('关闭超时'));
  await act(async () => api.terminal.write('session-2', '后台输出'));
  await chooseFromMenu(1, '关闭当前');
  await act(async () => buttonWithText('[role="alertdialog"] button', '关闭终端').click());
  expect(element('[aria-label="运行错误"]').textContent).toContain('关闭超时');
  expect(element(selector).title).toContain('1 个会话有新输出');
  await act(async () => root.render(<App key="reloaded" />));
  expect(document.querySelectorAll('[role="tab"]')).toHaveLength(3);
  expect(element(selector).title).toBe(originalTitle);
});

it('重命名时输入法确认与取消不提交或退出，合成后提交只重命名一次', async () => {
  const rename = vi.spyOn(api.sessions, 'rename');
  await press(element('[role="tab"]'), 'F2');
  const input = element('#session-rename-input');
  await compose(input);
  expect(rename).not.toHaveBeenCalled();
  await act(async () => {
    input.closest('form')?.requestSubmit();
  });
  expect(rename).toHaveBeenCalledExactlyOnceWith('session-1', 'session 1');
});

it('重命名保存时标记忙碌，失败后恢复可重试状态', async () => {
  let fail!: (error: Error) => void;
  const result = new Promise<never>((_, reject) => {
    fail = reject;
  });
  const rename = vi.spyOn(api.sessions, 'rename').mockReturnValueOnce(result);
  await press(element('[role="tab"]'), 'F2');
  const save = buttonWithText('[role="dialog"] button', '保存');
  await act(async () => save.click());
  expect(save.getAttribute('aria-busy')).toBe('true');
  expect(save.matches(':disabled')).toBe(true);
  expect(save.textContent).toBe('保存中…');
  await act(async () => save.click());
  expect(rename).toHaveBeenCalledOnce();
  await act(async () => fail(new Error('无法保存名称')));
  await press(document.activeElement!, 'Escape');
  expect(save.getAttribute('aria-busy')).toBe('false');
  expect(save.matches(':disabled')).toBe(false);
  expect(save.textContent).toBe('保存');
});

it.each(['escape', 'confirm', 'close'] as const)(
  '重命名失败后以 %s 关闭错误提示，回到名称输入框',
  async (dismiss) => {
    vi.spyOn(api.sessions, 'rename').mockRejectedValueOnce(new Error('无法保存名称'));
    const write = vi.spyOn(api.terminal, 'write');
    await press(element('[role="tab"]'), 'F2');
    const input = element('#session-rename-input');
    await act(async () => input.closest('form')?.requestSubmit());
    const error = element('[aria-label="运行错误"]');
    expect(error.contains(document.activeElement)).toBe(true);
    if (dismiss === 'escape') {
      await press(document.activeElement!, 'Escape');
    } else {
      const button =
        dismiss === 'close'
          ? element('[aria-label="关闭错误提示"]')
          : buttonWithText('[aria-label="运行错误"] button', '知道了');
      await act(async () => button.click());
    }
    expect(error.isConnected).toBe(false);
    expect(document.activeElement).toBe(input);
    await press(document.activeElement!, 'x', { keyCode: 88 });
    expect(write).not.toHaveBeenCalled();
    await press(document.activeElement!, 'Escape');
    expect(input.isConnected).toBe(false);
    expect(document.activeElement).toBe(element('.xterm-helper-textarea'));
  },
);

it('重命名失败后先处理待决审批，审批超时后回到名称输入框', async () => {
  vi.spyOn(api.sessions, 'rename').mockRejectedValueOnce(new Error('无法保存名称'));
  const write = vi.spyOn(api.terminal, 'write');
  await press(element('[role="tab"]'), 'F2');
  const input = element('#session-rename-input');
  await act(async () => input.closest('form')?.requestSubmit());
  const error = element('[aria-label="运行错误"]');
  await act(async () => window.__synapseMockMcpApproval?.('example'));
  expect(error.contains(document.activeElement)).toBe(true);
  await press(document.activeElement!, 'Escape');
  expect(document.activeElement).toBe(element('.approval-card'));
  await act(async () => window.__synapseMockMcpTimeout?.());
  expect(document.activeElement).toBe(input);
  await press(document.activeElement!, 'x', { keyCode: 88 });
  expect(write).not.toHaveBeenCalled();
});

it('新建会话在输入法选词期间不创建或关闭，选词后才接受正常提交', async () => {
  const create = vi.spyOn(api.sessions, 'create');
  await press(window, 't', { ctrlKey: true });
  const input = element('#prototype-session-name');
  await compose(input);
  expect(create).not.toHaveBeenCalled();
  await act(async () => input.closest('form')?.requestSubmit());
  expect(create).toHaveBeenCalledTimes(1);
});

it('查找框在合成时保留焦点与查询，下一次独立 Enter 才翻页', async () => {
  await press(window, 'f', { ctrlKey: true });
  const search = element('[aria-label="搜索终端输出"]');
  const next = vi.spyOn(SearchAddon.prototype, 'findNext');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
      search,
      '工作区',
    );
    search.dispatchEvent(new Event('input', { bubbles: true }));
  });
  next.mockClear();
  await compose(search);
  expect(next).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(search);
  await press(search, 'Enter');
  expect(next).toHaveBeenCalledOnce();
});

it('全部会话选词时不切换或关闭，独立方向键与回车只选择下一项', async () => {
  const write = vi.spyOn(api.terminal, 'write');
  await act(async () => element('button[aria-label="全部会话"]').click());
  const input = element('[aria-label="搜索会话"]');
  const initial = input.getAttribute('aria-activedescendant');
  await compose(input);
  expect(input.getAttribute('aria-activedescendant')).toBe(initial);
  await press(input, 'ArrowDown');
  const option = document.getElementById(input.getAttribute('aria-activedescendant') ?? '');
  if (!option) throw new Error('缺少当前候选');
  const name = option.getAttribute('aria-label');
  await press(input, 'Enter');
  expect(input.isConnected).toBe(false);
  expect(element('[role="tab"][aria-selected="true"]').getAttribute('aria-label')).toBe(name);
  expect(write).not.toHaveBeenCalled();
});

it('关闭窗格时保留确认和原布局，直到会话实际关闭才折叠', async () => {
  await act(async () => element('[aria-label="向右拆分窗格"]').click());
  expect(document.querySelectorAll('[data-pane-id]')).toHaveLength(2);
  let complete!: (closed: boolean) => void;
  const result = new Promise<boolean>((resolve) => {
    complete = resolve;
  });
  const close = vi.spyOn(api.sessions, 'close').mockReturnValue(result);
  await act(async () => element('[aria-label="关闭窗格"]').click());
  const dialog = element('[role="alertdialog"]');
  expect(dialog.textContent).toContain('折叠');
  const confirm = buttonWithText('[role="alertdialog"] button', '关闭终端');
  await act(async () => confirm.click());
  await press(dialog, 'Escape');
  expect(dialog.isConnected).toBe(true);
  expect(confirm.getAttribute('aria-busy')).toBe('true');
  expect(document.querySelectorAll('[data-pane-id]')).toHaveLength(2);
  await act(async () => complete(true));
  expect(close).toHaveBeenCalledOnce();
  expect(dialog.isConnected).toBe(false);
  expect(document.querySelectorAll('[data-pane-id]')).toHaveLength(1);
});

it('空窗格接管全部空间后，隐藏会话的状态更新不会触发初选', async () => {
  await act(async () => element('[aria-label="向右拆分窗格"]').click());
  await press(window, 'w', { ctrlKey: true });
  await act(async () => buttonWithText('[role="alertdialog"] button', '关闭终端').click());
  const emptyId = element('[data-focused="true"]').dataset.paneId;
  await press(window, '1', { ctrlKey: true });
  await act(async () => element('[aria-label="关闭窗格"]').click());
  await act(async () => buttonWithText('[role="alertdialog"] button', '关闭终端').click());
  await act(async () => {
    await api.sessions.rename('session-2', '后台任务');
  });
  expect(document.querySelectorAll('[data-pane-id]')).toHaveLength(1);
  const pane = element('[data-focused="true"]');
  expect(pane.dataset.paneId).toBe(emptyId);
  expect(pane.dataset.sessionId).toBe('');
  expect(document.activeElement).toBe(pane);
  expect(element('[role="tab"]').textContent).toContain('后台任务');
});

async function searchDuringUnshare(closePane: boolean) {
  await chooseFromMenu(1, '共享到 MCP');
  await press(element('[aria-label="关闭共享信息窗口"]'), 'Escape');
  if (closePane) {
    await act(async () => element('[aria-label="关闭窗格"]').click());
    await act(async () => buttonWithText('[role="alertdialog"] button', '关闭终端').click());
  }
  let complete!: () => void;
  vi.spyOn(api.mcp, 'unshareSession').mockReturnValueOnce(
    new Promise((resolve) => {
      complete = () => resolve([]);
    }),
  );
  await chooseFromMenu(closePane ? 0 : 1, '取消共享');
  await press(window, 'o', { ctrlKey: true, shiftKey: true });
  return { search: element('[aria-label="搜索会话"]'), complete };
}

it('空窗格中取消共享完成时保留全部会话的搜索焦点和候选', async () => {
  const { search, complete } = await searchDuringUnshare(true);
  await press(search, 'ArrowDown');
  await act(async () => complete());
  expect(document.activeElement).toBe(search);
  await press(search, 'Enter');
  expect(element('[data-focused="true"]').dataset.sessionId).toBe('session-3');
});

it.each([
  [true, 'button[aria-label="全部会话"]'],
  [false, '[role="tab"][aria-selected="true"]'],
] as const)('取消共享完成时保留退出搜索后的焦点（关闭窗格 %s）', async (closePane, selector) => {
  const { search, complete } = await searchDuringUnshare(closePane);
  await press(search, 'Escape');
  const trigger = element(selector);
  expect(document.activeElement).toBe(trigger);
  await act(async () => complete());
  expect(document.activeElement).toBe(trigger);
});

it('关闭完成前焦点已转移到左侧时，折叠右下窗格保留左侧焦点', async () => {
  await act(async () => element('[aria-label="向右拆分窗格"]').click());
  await act(async () => element('[aria-label="向下拆分窗格"]').click());
  const left = element('[data-pane-id] .xterm-helper-textarea');
  const close = api.sessions.close;
  vi.spyOn(api.sessions, 'close').mockImplementationOnce(async (id) => {
    left.focus();
    return close(id);
  });
  await act(async () => element('[aria-label="关闭窗格"]').click());
  await act(async () => buttonWithText('[role="alertdialog"] button', '关闭终端').click());
  expect(document.querySelectorAll('[data-pane-id]')).toHaveLength(2);
  expect(element('[data-focused="true"] .xterm-helper-textarea')).toBe(left);
  expect(document.activeElement).toBe(left);
});

it('嵌套窗格关闭失败后保留布局和原输入焦点', async () => {
  await act(async () => element('[aria-label="向右拆分窗格"]').click());
  await act(async () => element('[aria-label="向下拆分窗格"]').click());
  const bindings = () =>
    [...document.querySelectorAll<HTMLElement>('[data-pane-id]')].map(
      (pane) => pane.dataset.sessionId,
    );
  const before = bindings();
  expect(before).toHaveLength(3);
  const focused = element('[data-focused="true"]');
  vi.spyOn(api.sessions, 'close').mockRejectedValueOnce(new Error('关闭超时'));
  await act(async () => element('[aria-label="关闭窗格"]').click());
  await act(async () => buttonWithText('[role="alertdialog"] button', '关闭终端').click());
  const error = element('[aria-label="运行错误"]');
  expect(error.textContent).toContain('关闭超时');
  expect(error.contains(document.activeElement)).toBe(true);
  await press(error, 'Escape');
  expect(error.isConnected).toBe(false);
  expect(bindings()).toEqual(before);
  expect(element('[data-focused="true"]')).toBe(focused);
  expect(document.activeElement).toBe(focused.querySelector('.xterm-helper-textarea'));
});

it('先打开关闭确认再收到审批，审批超时不改变取消按钮焦点', async () => {
  await press(window, 'w', { ctrlKey: true });
  const cancel = buttonWithText('[role="alertdialog"] button', '取消');
  expect(document.activeElement).toBe(cancel);
  await act(async () => {
    window.__synapseMockMcpApproval?.('example');
  });
  expect(document.activeElement).toBe(cancel);
  await act(async () => {
    window.__synapseMockMcpTimeout?.();
  });
  expect(document.activeElement).toBe(cancel);
  await press(cancel, 'Escape');
  expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  expect(document.querySelector('[aria-label="MCP 审批"]')).toBeNull();
});

it.each([false, true])('关闭失败后按审批是否已超时（%s）归还焦点', async (timedOut) => {
  const write = vi.spyOn(api.terminal, 'write');
  const decide = vi.spyOn(api.mcp, 'decideApproval');
  const terminal = element('.xterm-helper-textarea');
  vi.spyOn(api.sessions, 'close').mockRejectedValueOnce(new Error('关闭失败'));
  await act(async () => element('[aria-label="关闭窗格"]').click());
  await act(async () => window.__synapseMockMcpApproval?.('example'));
  await act(async () => buttonWithText('[role="alertdialog"] button', '关闭终端').click());
  const error = element('[aria-label="运行错误"]');
  expect(error.contains(document.activeElement)).toBe(true);
  if (timedOut) {
    await act(async () => window.__synapseMockMcpTimeout?.());
    expect(error.contains(document.activeElement)).toBe(true);
  }
  await press(document.activeElement!, 'Escape');
  expect(error.isConnected).toBe(false);
  if (!timedOut) {
    const approval = element('[aria-label="MCP 审批"]');
    expect(approval.contains(document.activeElement)).toBe(true);
    await press(document.activeElement!, 'x', { keyCode: 88 });
    expect(write).not.toHaveBeenCalled();
    await act(async () => window.__synapseMockMcpTimeout?.());
  }
  expect(document.querySelector('[aria-label="MCP 审批"]')).toBeNull();
  expect(decide).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(terminal);
});

it.each(['取消', '关闭终端'])(
  '审批先到，另一个会话的确认框选择%s后焦点回到待决卡片',
  async (label) => {
    const decide = vi.spyOn(api.mcp, 'decideApproval');
    await act(async () => {
      window.__synapseMockMcpApproval?.('example');
    });
    expect(element('[aria-label="MCP 审批"]').contains(document.activeElement)).toBe(true);
    const second = document.querySelectorAll<HTMLElement>('.session-tab-close')[1];
    if (!second) throw new Error('缺少第二个会话的关闭操作');
    await act(async () => second.click());
    const dialog = element('[aria-label="操作确认"]');
    expect(dialog.contains(document.activeElement)).toBe(true);
    await act(async () => buttonWithText('[role="alertdialog"] button', label).click());
    expect(element('[aria-label="MCP 审批"]').contains(document.activeElement)).toBe(true);
    expect(decide).not.toHaveBeenCalled();
  },
);

it('等待关闭期间取消共享失败，确认框结算后再显示错误和待决审批', async () => {
  await chooseFromMenu(1, '共享到 MCP');
  await press(element('[aria-label="关闭共享信息窗口"]'), 'Escape');
  let failUnshare!: (error: Error) => void;
  let finishClose!: (closed: boolean) => void;
  vi.spyOn(api.mcp, 'unshareSession').mockReturnValueOnce(
    new Promise((_, reject) => {
      failUnshare = reject;
    }),
  );
  const close = vi.spyOn(api.sessions, 'close').mockReturnValueOnce(
    new Promise((resolve) => {
      finishClose = resolve;
    }),
  );
  await chooseFromMenu(1, '取消共享');
  await chooseFromMenu(2, '关闭当前');
  await act(async () => buttonWithText('[role="alertdialog"] button', '关闭终端').click());
  const confirm = element('[aria-label="操作确认"]');
  await act(async () => window.__synapseMockMcpApproval?.('example'));
  await act(async () => failUnshare(new Error('取消失败')));
  expect(document.activeElement).toBe(confirm);
  await press(confirm, 'Escape');
  expect(close).toHaveBeenCalledExactlyOnceWith('session-3');
  await act(async () => finishClose(true));
  const error = element('[aria-label="运行错误"]');
  expect(error.textContent).toContain('取消失败');
  expect(error.contains(document.activeElement)).toBe(true);
  await press(document.activeElement!, 'Escape');
  expect(document.activeElement).toBe(element('.approval-card'));
});

it('等待关闭时到达并超时的审批不会夺焦，关闭结算后不再出现', async () => {
  let complete!: (closed: boolean) => void;
  const result = new Promise<boolean>((resolve) => {
    complete = resolve;
  });
  const decide = vi.spyOn(api.mcp, 'decideApproval');
  vi.spyOn(api.sessions, 'close').mockReturnValue(result);
  await chooseFromMenu(1, '关闭当前');
  await act(async () => buttonWithText('[role="alertdialog"] button', '关闭终端').click());
  const dialog = element('[role="alertdialog"]');
  await act(async () => {
    window.__synapseMockMcpApproval?.('example');
  });
  expect(dialog.contains(document.activeElement)).toBe(true);
  await act(async () => {
    window.__synapseMockMcpTimeout?.();
  });
  expect(dialog.contains(document.activeElement)).toBe(true);
  await act(async () => complete(true));
  expect(dialog.isConnected).toBe(false);
  expect(document.querySelector('[aria-label="MCP 审批"]')).toBeNull();
  expect(decide).not.toHaveBeenCalled();
});

it('取消共享失败期间收到审批，消错后先处理审批再回到共享信息窗口', async () => {
  await chooseFromMenu(1, '共享到 MCP');
  const write = vi.spyOn(api.terminal, 'write');
  vi.spyOn(api.mcp, 'unshareSession').mockRejectedValueOnce(new Error('取消失败'));
  await act(async () => buttonWithText('.share-dialog-actions button', '取消共享').click());
  const error = element('[aria-label="运行错误"]');
  await act(async () => window.__synapseMockMcpApproval?.('example'));
  expect(error.contains(document.activeElement)).toBe(true);
  await press(document.activeElement!, 'Escape');
  expect(document.activeElement).toBe(element('.approval-card'));
  await press(document.activeElement!, 'Escape');
  await press(document.activeElement!, 'x', { keyCode: 88 });
  expect(write).not.toHaveBeenCalled();
  await act(async () => window.__synapseMockMcpTimeout?.());
  expect(document.activeElement).toBe(element('[aria-label="关闭共享信息窗口"]'));
});

it('取消共享失败遮挡已提交的审批，消错后仍只允许一次未结算的裁决', async () => {
  await chooseFromMenu(1, '共享到 MCP');
  let failUnshare!: (error: Error) => void;
  let finishDecision!: () => void;
  vi.spyOn(api.mcp, 'unshareSession').mockReturnValueOnce(
    new Promise((_, reject) => {
      failUnshare = reject;
    }),
  );
  const decide = vi.spyOn(api.mcp, 'decideApproval').mockReturnValueOnce(
    new Promise((resolve) => {
      finishDecision = resolve;
    }),
  );
  await act(async () => buttonWithText('.share-dialog-actions button', '取消共享').click());
  await act(async () => window.__synapseMockMcpApproval?.('example'));
  await act(async () => element('[data-decision="denied"]').click());
  await act(async () => failUnshare(new Error('取消失败')));
  expect(element('[aria-label="运行错误"]').contains(document.activeElement)).toBe(true);
  await press(document.activeElement!, 'Escape');
  const deny = element('[data-decision="denied"]');
  expect(deny.matches(':disabled')).toBe(true);
  await act(async () => deny.click());
  expect(decide).toHaveBeenCalledOnce();
  await act(async () => finishDecision());
  expect(deny.isConnected).toBe(false);
  expect(document.activeElement).toBe(element('[aria-label="关闭共享信息窗口"]'));
});

async function startExternalExecution(command: string): Promise<HTMLElement> {
  await act(async () => window.__synapseMockMcpApproval?.(command));
  await act(async () => element('[data-decision="allow_once"]').click());
  return element('[aria-label="中断外部执行"]');
}

it('中断应答前重复点击、切换会话再返回都只写入一次，完成后仍可手动中断', async () => {
  const interrupt = await startExternalExecution('long-running-task');
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const write = vi.spyOn(api.terminal, 'write').mockReturnValueOnce(pending);
  await act(async () => {
    interrupt.click();
    interrupt.click();
  });
  await press(window, '2', { ctrlKey: true });
  expect(document.querySelector('[aria-label="中断外部执行"]')).toBeNull();
  await press(window, '1', { ctrlKey: true });
  const resumed = element('[aria-label="中断外部执行"]');
  await act(async () => resumed.click());
  expect(write.mock.calls).toEqual([['session-1', '\x03']]);
  expect(resumed.matches(':disabled')).toBe(true);
  expect(resumed.getAttribute('aria-busy')).toBe('true');
  expect(resumed.textContent).toContain('发送中');
  await act(async () => finish());
  expect(resumed.matches(':disabled')).toBe(false);
  expect(resumed.getAttribute('aria-busy')).toBe('false');
  expect(resumed.textContent).toBe('中断');
  await act(async () => resumed.click());
  expect(write).toHaveBeenCalledTimes(2);
});

it('新执行可独立中断，只显示本次中断的失败原因，手动重试后清除', async () => {
  const first = await startExternalExecution('first');
  let rejectFirst!: (error: Error) => void;
  let rejectNext!: (error: Error) => void;
  const write = vi
    .spyOn(api.terminal, 'write')
    .mockReturnValueOnce(
      new Promise<void>((_, reject) => {
        rejectFirst = reject;
      }),
    )
    .mockReturnValueOnce(
      new Promise<void>((_, reject) => {
        rejectNext = reject;
      }),
    );
  await act(async () => first.click());
  await act(async () => window.__synapseMockMcpFinish?.());
  const next = await startExternalExecution('next');
  await act(async () => next.click());
  expect(write).toHaveBeenCalledTimes(2);
  await act(async () => rejectFirst(new Error('上一执行中断失败')));
  expect(document.querySelector('[role="alert"]')).toBeNull();
  expect(next.matches(':disabled')).toBe(true);
  await act(async () => rejectNext(new Error('Session is not running')));
  expect(element('[role="alert"]').textContent).toContain('中断未确认：终端会话未在运行');
  expect(element('code[aria-label="外部执行命令：next"]').textContent).toBe('next');
  expect(next.matches(':disabled')).toBe(false);
  expect(write).toHaveBeenCalledTimes(2);
  await act(async () => next.click());
  expect(write).toHaveBeenCalledTimes(3);
  expect(document.querySelector('[role="alert"]')).toBeNull();
});

it('审批提交中不重复裁决，失败后保留卡片并允许重试', async () => {
  let reject!: (error: Error) => void;
  const pending = new Promise<void>((_, fail) => {
    reject = fail;
  });
  const decide = vi.spyOn(api.mcp, 'decideApproval').mockReturnValueOnce(pending);
  await act(async () => {
    window.__synapseMockMcpApproval?.('example');
  });
  const deny = element('[data-decision="denied"]');
  await act(async () => {
    deny.click();
    deny.click();
  });
  expect(decide).toHaveBeenCalledOnce();
  expect(deny.matches(':disabled')).toBe(true);
  await act(async () => reject(new Error('服务不可用')));
  expect(element('.approval-card [role="alert"]').textContent).toContain('服务不可用');
  await act(async () => deny.click());
  expect(decide).toHaveBeenCalledTimes(2);
  expect(deny.isConnected).toBe(false);
});

it('单独审批超时仅在卡片仍占用焦点时归还原焦点', async () => {
  const original = element('.xterm-helper-textarea');
  original.focus();
  await act(async () => {
    window.__synapseMockMcpApproval?.('example');
  });
  expect(element('.approval-card').contains(document.activeElement)).toBe(true);
  await act(async () => {
    window.__synapseMockMcpTimeout?.();
  });
  expect(document.activeElement).toBe(original);
  await act(async () => {
    window.__synapseMockMcpApproval?.('example');
  });
  const tab = element('[role="tab"]');
  tab.focus();
  await act(async () => {
    window.__synapseMockMcpTimeout?.();
  });
  expect(document.activeElement).toBe(tab);
});

it.each([
  ['read_only', '只读'],
  ['managed', '托管'],
  ['full', '完全权限'],
] as const)(
  '共享窗口显示%s及只读核对步骤，不自动发起操作，只有取消共享会清除徽标',
  async (mode, label) => {
    await api.mcp.updateSettings({
      approvalMode: mode,
      token: 'test-value-private',
      enabled: true,
    });
    const unshare = vi.spyOn(api.mcp, 'unshareSession');
    const settings = vi.spyOn(api.mcp, 'updateSettings');
    const write = vi.spyOn(api.terminal, 'write');
    await chooseFromMenu(1, '共享到 MCP');
    const dialog = element('[aria-label="共享终端会话"]');
    expect(dialog.textContent).toContain(`审批模式：${label}`);
    expect(dialog.textContent).toContain('内嵌 MCP Server 可连接');
    expect(dialog.textContent).not.toContain('test-value-private');
    const guide = element('[aria-label="首次只读核对"]');
    expect(guide.textContent).toMatch(
      /共享后.*本地.*echo SYNAPSE_OK.*synapse_status.*synapse_observe.*SYNAPSE_OK/,
    );
    expect(guide.textContent).not.toContain('synapse_execute');
    expect(write).not.toHaveBeenCalled();
    expect(settings).not.toHaveBeenCalled();
    const close = element('[aria-label="关闭共享信息窗口"]');
    expect(dialog.textContent).toContain('保留共享');
    await act(async () => close.click());
    expect(unshare).not.toHaveBeenCalled();
    expect(document.querySelectorAll('.session-tab .session-shared-indicator')).toHaveLength(1);
    await chooseFromMenu(1, '查看共享信息');
    await act(async () => buttonWithText('.share-dialog-actions button', '取消共享').click());
    expect(unshare).toHaveBeenCalledExactlyOnceWith('session-2');
    expect(document.querySelector('.session-tab .session-shared-indicator')).toBeNull();
  },
);

async function observeSessionChanges() {
  const subscribe = vi.spyOn(api.sessions, 'onChanged');
  await act(async () => root.render(<App key="status" />));
  const notify = subscribe.mock.calls.at(-1)?.[0];
  if (!notify) throw new Error('未订阅会话状态');
  return notify;
}

it.each(['窗口打开后', '等待共享应答时', '等待服务状态时'])(
  '%s会话退出，移除其共享信息并忽略迟到的应答',
  async (phase) => {
    const notify = await observeSessionChanges();
    await chooseFromMenu(0, '共享到 MCP');
    await press(element('[aria-label="关闭共享信息窗口"]'), 'Escape');
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    if (phase === '等待共享应答时') {
      const share = api.mcp.shareSession;
      vi.spyOn(api.mcp, 'shareSession').mockImplementationOnce(async (id) => {
        const shared = await share(id);
        await pending;
        return shared;
      });
    } else if (phase === '等待服务状态时') {
      const status = api.mcp.getStatus;
      vi.spyOn(api.mcp, 'getStatus').mockImplementationOnce(() => pending.then(status));
    }
    await chooseFromMenu(1, '共享到 MCP');
    const dialog = '[aria-label="共享终端会话"]';
    if (phase === '窗口打开后') expect(element(dialog).textContent).toContain('已共享');
    await act(async () => {
      await api.mcp.unshareSession('session-2');
      notify({ id: 'session-2', title: 'session 2', terminalType: 'Git Bash', pty: 'exited' });
    });
    expect(document.querySelector(dialog)).toBeNull();
    await act(async () => finish());
    expect(document.querySelector(dialog)).toBeNull();
    expect(document.querySelectorAll('.session-tab .session-shared-indicator')).toHaveLength(1);
    expect(document.activeElement).toBe(element('.xterm-helper-textarea'));
  },
);

it('其他会话的共享应答晚到时，已退出项不恢复共享徽标', async () => {
  const notify = await observeSessionChanges();
  await chooseFromMenu(0, '共享到 MCP');
  await press(element('[aria-label="关闭共享信息窗口"]'), 'Escape');
  const snapshot = await api.mcp.shareSession('session-2');
  let finish!: () => void;
  vi.spyOn(api.mcp, 'shareSession').mockReturnValueOnce(
    new Promise((resolve) => {
      finish = () => resolve(snapshot);
    }),
  );
  await chooseFromMenu(1, '共享到 MCP');
  await act(async () => {
    await api.mcp.unshareSession('session-1');
    notify({ id: 'session-1', title: 'session 1', terminalType: 'Git Bash', pty: 'exited' });
  });
  await act(async () => finish());
  expect(element('[aria-label="共享终端会话"]').textContent).toContain('session-2');
  expect(document.querySelectorAll('.session-tab .session-shared-indicator')).toHaveLength(1);
});

it('后发共享失败时，先发请求迟到成功仍更新徽标并保留错误提示', async () => {
  const share = api.mcp.shareSession;
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  vi.spyOn(api.mcp, 'shareSession')
    .mockImplementationOnce(async (id) => {
      await pending;
      return share(id);
    })
    .mockRejectedValueOnce(new Error('后发共享失败'));
  await chooseFromMenu(0, '共享到 MCP');
  await chooseFromMenu(1, '共享到 MCP');
  await act(async () => finish());
  expect(element('[aria-label="运行错误"]').textContent).toContain('后发共享失败');
  expect(document.querySelector('[aria-label="共享终端会话"]')).toBeNull();
  expect(element('[role="tab"]').querySelector('.session-shared-indicator')).toBeTruthy();
});

it('等待服务状态时从设置取消共享，迟到的状态不会再打开共享信息', async () => {
  const status = api.mcp.getStatus;
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  vi.spyOn(api.mcp, 'getStatus').mockImplementationOnce(() => pending.then(status));
  await chooseFromMenu(1, '共享到 MCP');
  await act(async () => element('[aria-label="设置"]').click());
  await act(async () => buttonWithText('.settings-nav button', 'MCP 服务').click());
  await act(async () => buttonWithText('button', '取消共享').click());
  await act(async () => finish());
  await act(async () => element('[aria-label="返回工作区"]').click());
  expect(document.querySelector('[aria-label="共享终端会话"]')).toBeNull();
  expect(document.querySelector('.session-tab .session-shared-indicator')).toBeNull();
});

it.each(['共享窗口', '设置'])('%s取消共享期间防连点，失败后保留共享并允许重试', async (entry) => {
  await chooseFromMenu(1, '共享到 MCP');
  if (entry === '设置') {
    await press(element('[aria-label="关闭共享信息窗口"]'), 'Escape');
    await act(async () => element('[aria-label="设置"]').click());
    await act(async () => buttonWithText('.settings-nav button', 'MCP 服务').click());
  }
  let reject!: (error: Error) => void;
  const pending = new Promise<never>((_, fail) => {
    reject = fail;
  });
  const unshare = vi.spyOn(api.mcp, 'unshareSession').mockReturnValueOnce(pending);
  const button = buttonWithText('button', '取消共享');
  await act(async () => button.click());
  await act(async () => button.click());
  expect(unshare).toHaveBeenCalledExactlyOnceWith('session-2');
  expect(button.hasAttribute('disabled')).toBe(true);
  expect(button.getAttribute('aria-busy')).toBe('true');
  expect(button.textContent).toContain('取消共享中');

  await act(async () => reject(new Error('取消失败')));
  expect(element('[role="alert"]').textContent).toBeTruthy();
  expect(button.hasAttribute('disabled')).toBe(false);
  expect(button.textContent).toBe('取消共享');
  expect(button.querySelector('.lucide-check')).toBeNull();
  expect(await api.mcp.listSharedSessions()).toHaveLength(1);
  if (entry === '共享窗口') {
    await act(async () => element('[aria-label="关闭错误提示"]').click());
    expect(document.activeElement).toBe(element('[aria-label="关闭共享信息窗口"]'));
  }
  await act(async () => button.click());
  expect(unshare).toHaveBeenCalledTimes(2);
  expect(await api.mcp.listSharedSessions()).toHaveLength(0);
  expect(button.isConnected).toBe(false);
});

it('无法读取审批模式时仍显示已共享与未运行警告，Escape 只关信息窗口', async () => {
  vi.spyOn(api.mcp, 'getSettings').mockRejectedValueOnce(new Error('读取失败'));
  await chooseFromMenu(0, '共享到 MCP');
  const dialog = element('[aria-label="共享终端会话"]');
  expect(dialog.textContent).toContain('审批模式：未知');
  expect(dialog.textContent).toContain('已共享');
  expect(dialog.textContent).toContain('内嵌 MCP Server 当前未运行');
  await press(element('[aria-label="关闭共享信息窗口"]'), 'Escape');
  expect(dialog.isConnected).toBe(false);
  expect(document.querySelector('.session-tab .session-shared-indicator')).not.toBeNull();
  expect((await api.mcp.listSharedSessions()).map((session) => session.id)).toEqual(['session-1']);
});

function buttonWithText(selector: string, text: string): HTMLElement {
  const button = [...document.querySelectorAll<HTMLElement>(selector)].find(
    (node) => node.textContent?.trim() === text,
  );
  if (!button) throw new Error(`找不到操作 ${text}`);
  return button;
}

async function chooseFromMenu(index: number, action: string): Promise<void> {
  const tab = document.querySelectorAll('[role="tab"]')[index];
  if (!tab) throw new Error(`找不到标签 ${index + 1}`);
  await press(tab, 'F10', { shiftKey: true });
  await act(async () => buttonWithText('[role="menuitem"]', action).click());
}

it('同名标签及关闭按钮显示对应 ID 后缀，关闭第二项后第一项恢复原名', async () => {
  await act(async () => {
    await api.sessions.rename('session-2', 'session 1');
  });
  const tabs = document.querySelectorAll('[role="tab"]');
  expect(tabs[0]?.getAttribute('aria-label')).toBe('session 1（ID 后缀 on-1） Git Bash');
  expect(tabs[1]?.getAttribute('aria-label')).toBe('session 1（ID 后缀 on-2） Git Bash');
  expect(tabs[0]?.textContent).toContain('…on-1');
  expect(tabs[1]?.textContent).toContain('…on-2');
  await act(async () => element('[aria-label="关闭 session 1（ID 后缀 on-2）"]').click());
  expect(element('[role="alertdialog"]').textContent).toContain('第 2 个标签');
  await act(async () => buttonWithText('[role="alertdialog"] button', '关闭终端').click());
  expect((await api.sessions.list()).map((session) => session.id)).toEqual([
    'session-1',
    'session-3',
  ]);
  expect(element('[role="tab"]').getAttribute('aria-label')).toBe('session 1 Git Bash');
});

async function createSameNameSession(): Promise<void> {
  await act(async () => {
    await api.sessions.create({
      title: 'session 3',
      terminalType: 'Git Bash',
      executable: 'bash',
      args: [],
      cwd: '/home/mock',
      env: {},
    });
  });
}

it.each([
  ['关闭所有', '全部关闭', ['session-1', 'session-2', 'session-3']],
  ['关闭右侧所有', '关闭所选', ['session-3']],
] as const)('%s仅提交打开确认时的目标，保留后来新增的同名会话', async (action, label, ids) => {
  const close = vi.spyOn(api.sessions, 'close');
  await chooseFromMenu(1, action);
  await createSameNameSession();
  const dialog = element('[role="alertdialog"]');
  expect(dialog.textContent).toContain(`清单中的 ${ids.length} 个终端会话`);
  expect(dialog.textContent).not.toContain('右侧的所有');
  expect([...dialog.querySelectorAll('code')].map((item) => item.textContent)).toEqual(ids);
  await act(async () => buttonWithText('[role="alertdialog"] button', label).click());
  expect(close.mock.calls.map(([id]) => id)).toEqual(ids);
  expect(await api.sessions.list()).toContainEqual(
    expect.objectContaining({ id: 'mock-session-4' }),
  );
});

async function startDelayedRestart(stale = 1): Promise<() => void> {
  window.history.replaceState(null, '', '/?sessions=3&stale=' + stale);
  api = createMockDesktopApi();
  window.synapseTerm = api;
  await act(async () => root.render(<App key="restart" />));
  const restart = api.sessions.restart;
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  vi.spyOn(api.sessions, 'restart').mockImplementationOnce(async (id, input) => {
    await pending;
    return restart(id, input);
  });
  await press(window, '1', { ctrlKey: true });
  await act(async () => buttonWithText('button', '重新启动').click());
  return finish;
}

it('只有重启目标显示进度，切换到其他终态项再返回仍能辨认请求', async () => {
  const finish = await startDelayedRestart(2);
  const restart = () => element('.session-ended-button.is-primary');
  expect(restart().getAttribute('aria-busy')).toBe('true');
  expect(restart().textContent).toContain('重启中');
  expect(restart().hasAttribute('disabled')).toBe(true);
  await act(async () => restart().click());
  expect(api.sessions.restart).toHaveBeenCalledTimes(1);
  await press(window, '2', { ctrlKey: true });
  expect(restart().getAttribute('aria-busy')).not.toBe('true');
  expect(restart().textContent).toBe('重新启动');
  await press(window, '1', { ctrlKey: true });
  expect(restart().getAttribute('aria-busy')).toBe('true');
  await act(async () => finish());
  expect(document.querySelector('.session-ended-banner')).toBeNull();
  await press(window, '2', { ctrlKey: true });
  expect(restart().hasAttribute('disabled')).toBe(false);
});

it('关闭左侧所有仅提交打开确认时仍存续的目标，不关闭原位重启的同名会话和锚点', async () => {
  const finish = await startDelayedRestart();
  const close = vi.spyOn(api.sessions, 'close');
  await chooseFromMenu(2, '关闭左侧所有');
  await act(async () => finish());
  await act(async () => buttonWithText('[role="alertdialog"] button', '关闭所选').click());
  expect(close.mock.calls).toEqual([['session-2']]);
  expect((await api.sessions.list()).map(({ id }) => id)).toEqual(['mock-session-4', 'session-3']);
});

it('确认中唯一目标重启后清单为空，禁用提交且可取消', async () => {
  const finish = await startDelayedRestart();
  const close = vi.spyOn(api.sessions, 'close');
  await chooseFromMenu(1, '关闭左侧所有');
  const dialog = element('[role="alertdialog"]');
  expect(dialog.textContent).toContain('终端已结束');
  expect(dialog.textContent).toContain('启动或运行中 0 个');
  await act(async () => finish());
  const confirm = buttonWithText('[role="alertdialog"] button', '关闭所选');
  expect(confirm.hasAttribute('disabled')).toBe(true);
  expect(dialog.textContent).toContain('没有可关闭的会话');
  expect(dialog.textContent).not.toContain('mock-session-4');
  expect(dialog.contains(document.activeElement)).toBe(true);
  await act(async () => confirm.click());
  await press(document.activeElement!, 'Escape');
  expect(dialog.isConnected).toBe(false);
  expect(close).not.toHaveBeenCalled();
});

it('关闭全部确认可用键盘逐项核对身份、状态和共享，新增项不改变清单，取消保留所有会话', async () => {
  await chooseFromMenu(1, '共享到 MCP');
  await press(element('[aria-label="关闭共享信息窗口"]'), 'Escape');
  const close = vi.spyOn(api.sessions, 'close');
  const write = vi.spyOn(api.terminal, 'write');
  await act(async () => element('[aria-label="全部会话"]').click());
  await act(async () => element('[aria-label="关闭全部终端"]').click());
  const dialog = element('[role="alertdialog"]');
  expect(document.activeElement?.textContent).toBe('取消');
  expect(dialog.textContent).toContain('工作区将回到空状态');
  await act(async () => {
    await api.sessions.rename('session-2', 'session 3');
  });
  await createSameNameSession();
  const list = element('[role="alertdialog"] [aria-label="待关闭会话"]');
  const rows = [...list.querySelectorAll('li')].map((row) => row.textContent);
  expect(rows).toEqual([
    expect.stringMatching(/session 1.*session-1.*终端运行中.*未共享/),
    expect.stringMatching(/session 3.*session-2.*终端运行中.*已共享/),
    expect.stringMatching(/session 3.*session-3.*终端运行中.*未共享/),
  ]);
  expect(dialog.textContent).toContain('3 个终端会话');
  expect(dialog.textContent).toContain('启动或运行中 3 个');
  expect(dialog.textContent).toContain('PTY 将被终止');
  expect(dialog.textContent).toContain('共享将失效');
  expect(dialog.textContent).toContain('保留窗格布局');
  expect(dialog.textContent).not.toContain('工作区将回到空状态');
  await press(document.activeElement!, 'Tab', { shiftKey: true });
  expect(document.activeElement).toBe(list);
  await press(list, 'PageDown');
  await press(list, 'Tab');
  expect(document.activeElement?.textContent).toBe('取消');
  await press(document.activeElement!, 'Escape');
  expect(close).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
  expect(await api.sessions.list()).toHaveLength(4);
  expect(document.activeElement).toBe(element('.xterm-helper-textarea'));
});

async function selectInOverview(...numbers: number[]): Promise<HTMLElement> {
  await act(async () => element('button[aria-label="全部会话"]').click());
  await act(async () => buttonWithText('[role="dialog"] button', '打开会话总览').click());
  await act(async () => buttonWithText('aside button', '多选').click());
  for (const number of numbers) {
    await act(async () =>
      element(`[aria-label="勾选 session ${number} session-${number}"]`).click(),
    );
  }
  return buttonWithText('aside button', '关闭已选');
}

it('关闭已选包含筛选隐藏项，取消后保留勾选和焦点，快捷键不穿透确认框', async () => {
  await chooseFromMenu(0, '共享到 MCP');
  await press(element('[aria-label="关闭共享信息窗口"]'), 'Escape');
  const close = vi.spyOn(api.sessions, 'close');
  const write = vi.spyOn(api.terminal, 'write');
  const trigger = await selectInOverview(1, 3);
  await act(async () => buttonWithText('aside button', '已共享 1').click());
  expect(element('[aria-label="会话总览"]').textContent).toContain('已选 2（筛选隐藏 1）');
  await act(async () => trigger.click());
  const dialog = element('[role="alertdialog"]');
  expect(document.activeElement?.textContent).toBe('取消');
  expect([...dialog.querySelectorAll('li code')].map((node) => node.textContent)).toEqual([
    'session-1',
    'session-3',
  ]);
  expect(dialog.textContent).toContain('确认关闭');
  await press(document.activeElement!, 'w', { ctrlKey: true });
  await press(document.activeElement!, 'p', { ctrlKey: true, shiftKey: true });
  await press(document.activeElement!, 'x');
  expect(document.querySelectorAll('[role="alertdialog"], [role="dialog"]')).toHaveLength(1);
  await press(document.activeElement!, 'Escape');
  expect(dialog.isConnected).toBe(false);
  expect(document.activeElement).toBe(trigger);
  expect(element('[aria-label="会话总览"]').textContent).toContain('已选 2（筛选隐藏 1）');
  expect(close).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});

it('关闭已选确认随退出通知更新状态、退出码、共享和运行数量', async () => {
  const notify = await observeSessionChanges();
  await chooseFromMenu(1, '共享到 MCP');
  await press(element('[aria-label="关闭共享信息窗口"]'), 'Escape');
  const trigger = await selectInOverview(2);
  await act(async () => trigger.click());
  const dialog = element('[role="alertdialog"]');
  expect(dialog.textContent).toContain('启动或运行中 1 个');
  expect(dialog.textContent).toContain('已共享');
  await act(async () => {
    await api.mcp.unshareSession('session-2');
    notify({
      id: 'session-2',
      title: '同名',
      terminalType: 'Git Bash',
      pty: 'failed',
      exitCode: 7,
    });
  });
  expect(dialog.textContent).toContain('启动或运行中 0 个');
  expect(dialog.querySelector('li')?.textContent).toMatch(/同名.*session-2.*退出码 7.*未共享/);
  expect(document.activeElement?.textContent).toBe('取消');
});

it('关闭已选的唯一目标被重启替换时，取消归焦查询框，不继承勾选', async () => {
  const finish = await startDelayedRestart();
  const trigger = await selectInOverview(1);
  await act(async () => trigger.click());
  await act(async () => finish());
  expect(buttonWithText('[role="alertdialog"] button', '确认关闭').hasAttribute('disabled')).toBe(
    true,
  );
  await act(async () => buttonWithText('[role="alertdialog"] button', '取消').click());
  expect(document.activeElement).toBe(element('[aria-label="搜索总览会话"]'));
  expect(document.querySelector('aside input:checked')).toBeNull();
});

it('关闭已选仅保留失败项，显示数量、完整 ID 和原因，再次确认只提交原失败 ID', async () => {
  window.history.replaceState(null, '', '/?sessions=20');
  api = createMockDesktopApi();
  window.synapseTerm = api;
  await act(async () => root.render(<App key="twenty" />));
  await act(async () => element('[role="tab"][aria-label="session 11 Git Bash"]').click());
  for (const index of [4, 14]) {
    await chooseFromMenu(index, '共享到 MCP');
    await press(element('[aria-label="关闭共享信息窗口"]'), 'Escape');
  }
  await act(async () => api.terminal.write('session-3', '保留后台输出'));
  const write = vi.spyOn(api.terminal, 'write');
  const closeSession = api.sessions.close;
  const close = vi.spyOn(api.sessions, 'close').mockImplementation(async (id) => {
    if (id !== 'session-5') return closeSession(id);
    await api.mcp.unshareSession(id);
    throw new Error('尚未确认终端退出');
  });
  const trigger = await selectInOverview(2, 5, 8);
  await act(async () => trigger.click());
  await act(async () => {
    await api.sessions.rename('session-5', 'session 3');
  });
  await act(async () => buttonWithText('[role="alertdialog"] button', '确认关闭').click());
  expect(close.mock.calls.map(([id]) => id)).toEqual(['session-2', 'session-5', 'session-8']);
  const error = element('[aria-label="运行错误"]');
  expect(error.textContent).toContain('已关闭 2 个');
  expect(error.textContent).toContain('未完成 1 个');
  expect(error.textContent).toContain('session 3');
  expect(error.textContent).toContain('session-5');
  expect(error.textContent).toContain('尚未确认终端退出');
  await createSameNameSession();
  await press(document.activeElement!, 'Escape');
  expect(document.activeElement).toBe(trigger);
  expect(
    [...document.querySelectorAll('aside input:checked')].map((input) => input.ariaLabel),
  ).toEqual(['勾选 session 3 session-5']);
  expect(element('[data-focused="true"]').dataset.sessionId).toBe('session-11');
  expect(element('aside [aria-description*="有新输出"]').ariaLabel).toContain('session 3');
  expect(element('[aria-label="会话总览"]').textContent).toContain('已共享 1');
  expect(close).toHaveBeenCalledTimes(3);
  close.mockImplementation(closeSession);
  await act(async () => trigger.click());
  const list = element('[aria-label="待关闭会话"]');
  expect(list.querySelectorAll('li')).toHaveLength(1);
  expect(list.querySelector('code')?.textContent).toBe('session-5');
  expect(list.textContent).toContain('未共享');
  await act(async () => buttonWithText('[role="alertdialog"] button', '确认关闭').click());
  expect(close.mock.calls.slice(3)).toEqual([['session-5']]);
  expect(trigger.hasAttribute('disabled')).toBe(true);
  expect(document.activeElement).toBe(element('[aria-label="搜索总览会话"]'));
  expect((await api.mcp.listSharedSessions()).map(({ id }) => id)).toEqual(['session-15']);
  expect(write).not.toHaveBeenCalled();
});

it('关闭已选等待中只发起一次，错误与审批依次接焦后回到剩余选择', async () => {
  const trigger = await selectInOverview(2, 3);
  let reject!: (reason: Error) => void;
  const pending = new Promise<boolean>((_, fail) => {
    reject = fail;
  });
  const close = vi.spyOn(api.sessions, 'close').mockReturnValueOnce(pending);
  const write = vi.spyOn(api.terminal, 'write');
  await act(async () => trigger.click());
  const dialog = element('[role="alertdialog"]');
  const confirm = buttonWithText('[role="alertdialog"] button', '确认关闭');
  await act(async () => {
    confirm.click();
    confirm.click();
  });
  await act(async () => window.__synapseMockMcpApproval?.('example'));
  expect(confirm.getAttribute('aria-busy')).toBe('true');
  expect(confirm.textContent).toContain('处理中');
  expect(dialog.querySelector('button:enabled')).toBeNull();
  expect(document.querySelectorAll('[role="tab"]')).toHaveLength(2);
  expect(document.querySelector('[role="tab"][aria-label="session 3 Git Bash"]')).toBeNull();
  await press(document.activeElement!, 'Tab');
  await press(document.activeElement!, 'Escape');
  await press(document.activeElement!, 'Enter');
  expect(dialog.contains(document.activeElement)).toBe(true);
  await act(async () => reject(new Error('超时')));
  expect(close.mock.calls).toEqual([['session-2'], ['session-3']]);
  expect(element('[aria-label="运行错误"]').contains(document.activeElement)).toBe(true);
  await press(document.activeElement!, 'Escape');
  expect(document.activeElement).toBe(element('.approval-card'));
  await act(async () => window.__synapseMockMcpTimeout?.());
  expect(document.activeElement).toBe(trigger);
  expect(write).not.toHaveBeenCalled();
});

it('关闭右侧部分失败不波及锚点与新增会话，显示每个失败的 ID 和原因', async () => {
  await createSameNameSession();
  const close = vi
    .spyOn(api.sessions, 'close')
    .mockRejectedValueOnce(new Error('关闭超时'))
    .mockRejectedValueOnce(new Error('会话忙碌'));
  await chooseFromMenu(0, '关闭右侧所有');
  await createSameNameSession();
  await act(async () => buttonWithText('[role="alertdialog"] button', '关闭所选').click());
  const error = element('[aria-label="运行错误"]');
  expect(error.textContent).toContain('已关闭 1 个，未完成 2 个');
  expect(error.textContent).toMatch(/session-2.*关闭超时/);
  expect(error.textContent).toMatch(/session-3.*会话忙碌/);
  expect(close.mock.calls).toEqual([['session-2'], ['session-3'], ['mock-session-4']]);
  expect(element('[data-focused="true"]').dataset.sessionId).toBe('session-1');
  expect((await api.sessions.list()).map(({ id }) => id)).toEqual([
    'session-1',
    'session-2',
    'session-3',
    'mock-session-5',
  ]);
});

it.each([
  ['关闭当前', '关闭终端', ['session-2']],
  ['关闭左侧所有', '关闭所选', ['session-1']],
  ['关闭右侧所有', '关闭所选', ['session-3']],
  ['关闭所有', '全部关闭', ['session-1', 'session-2', 'session-3']],
] as const)('从第二个同名标签选择%s，实际关闭返回前只提交一次', async (action, label, ids) => {
  await act(async () => {
    await api.sessions.rename('session-2', 'session 1');
  });
  let complete!: () => void;
  const result = new Promise<void>((resolve) => {
    complete = resolve;
  });
  const close = vi.spyOn(api.sessions, 'close').mockImplementation(async (id) => {
    await result;
    if (action === '关闭所有' && id === 'session-2') throw new Error('关闭超时');
    return true;
  });
  await chooseFromMenu(1, action);
  const dialog = element('[role="alertdialog"]');
  if (action !== '关闭所有') expect(dialog.textContent).toContain('第 2 个标签');
  const confirm = buttonWithText('[role="alertdialog"] button', label);
  await act(async () => confirm.click());
  expect(dialog.isConnected).toBe(true);
  expect(confirm.getAttribute('aria-busy')).toBe('true');
  await act(async () => confirm.click());
  await press(dialog, 'Enter');
  await press(dialog, 'Escape');
  expect(dialog.isConnected).toBe(true);
  expect(dialog.contains(document.activeElement)).toBe(true);
  await act(async () => complete());
  expect(close.mock.calls.map(([id]) => id)).toEqual(ids);
  expect(dialog.isConnected).toBe(false);
  if (action === '关闭所有') {
    expect(document.querySelectorAll('[role="tab"]')).toHaveLength(1);
    expect(element('[role="alertdialog"]').textContent).toContain('关闭超时');
  }
});
