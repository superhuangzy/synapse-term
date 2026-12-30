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
