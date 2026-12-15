// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { App } from './app.js';
import { createMockDesktopApi } from './mock-api.js';

// 这里验证从菜单到布局、Session 和 Sharing 的编排；真实 xterm 焦点由 E2E 覆盖。
vi.mock('./terminal/terminal-view.js', () => ({ TerminalView: () => null }));

let root: Root;
let host: HTMLDivElement;
const scrollIntoView = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  Element.prototype.scrollIntoView = vi.fn();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  delete window.synapseTerm;
  if (scrollIntoView) Object.defineProperty(Element.prototype, 'scrollIntoView', scrollIntoView);
  else Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function tabs(): HTMLButtonElement[] {
  return [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
}

function panes(): HTMLElement[] {
  return [...host.querySelectorAll<HTMLElement>('[data-pane-id]')];
}

async function chooseMenuAction(index: number, label: string): Promise<void> {
  const target = tabs()[index];
  if (!target) throw new Error(`没有第 ${index + 1} 个标签`);
  await act(async () => {
    target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  });
  const actions = [...host.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
  const action = actions.find((button) => button.textContent?.trim() === label);
  if (!action) throw new Error(`缺少菜单项「${label}」`);
  await act(async () => action.click());
}

async function renderSessions(count: number, width = 800, height = 600) {
  const api = createMockDesktopApi();
  window.synapseTerm = api;
  for (let index = 0; index < count; index += 1) {
    await api.sessions.create({
      title: '任务',
      terminalType: 'Zsh',
      executable: '/bin/zsh',
      args: [],
      env: {},
      cwd: '/home/mock',
    });
  }
  const sessions = await api.sessions.list();
  const last = sessions.at(-1);
  if (!last) throw new Error('缺少待并排显示的 Session');
  const sharing = await api.mcp.shareSession(last.id);
  const create = vi.spyOn(api.sessions, 'create');
  const close = vi.spyOn(api.sessions, 'close');
  const share = vi.spyOn(api.mcp, 'shareSession');
  const unshare = vi.spyOn(api.mcp, 'unshareSession');
  await act(async () => root.render(<App />));
  const source = panes()[0];
  if (!source) throw new Error('缺少初始窗格');
  vi.spyOn(source, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, width, height));
  return { api, source, sharing, create, close, share, unshare, ids: sessions.map((s) => s.id) };
}

it('保留 20 个 Session 时从同名标签的菜单向右并排，原位置、ID 与 Sharing 不变', async () => {
  const { api, source, sharing, create, close, share, unshare, ids } = await renderSessions(20);
  expect(source.dataset.sessionId).toBe(ids[0]);

  await chooseMenuAction(19, '向右并排显示');

  expect(panes().map((pane) => pane.dataset.sessionId)).toEqual([ids[0], ids[19]]);
  expect(panes()[0]?.dataset.paneId).toBe(source.dataset.paneId);
  expect(panes()[1]?.dataset.focused).toBe('true');
  expect(host.querySelector('.split-pane-split.is-row')).not.toBeNull();
  expect(host.querySelector('[role="menu"]')).toBeNull();
  expect(tabs()).toHaveLength(20);
  expect(tabs()[19]?.getAttribute('aria-selected')).toBe('true');
  expect(tabs()[19]?.querySelector('[aria-label="已共享到 MCP"]')).not.toBeNull();
  expect(create).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  expect(await api.mcp.listSharedSessions()).toEqual(sharing);
  expect(share).not.toHaveBeenCalled();
  expect(unshare).not.toHaveBeenCalled();
});

it('向下并排后，选择已显示项只聚焦原窗格', async () => {
  const { create, close, ids } = await renderSessions(2);
  await chooseMenuAction(1, '向下并排显示');
  expect(host.querySelector('.split-pane-split.is-column')).not.toBeNull();
  expect(panes().map((pane) => pane.dataset.sessionId)).toEqual(ids);
  const paneIds = panes().map((pane) => pane.dataset.paneId);
  await chooseMenuAction(0, '聚焦所在窗格');
  expect(panes().map((pane) => pane.dataset.paneId)).toEqual(paneIds);
  expect(panes().map((pane) => pane.dataset.sessionId)).toEqual(ids);
  expect(panes()[0]?.dataset.focused).toBe('true');
  expect(tabs()[0]?.getAttribute('aria-selected')).toBe('true');
  expect(create).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
});

it('未绑定的 Session 填充当前空窗格，不拆分，不影响可见的 Session', async () => {
  const { create, close, ids } = await renderSessions(3);
  await chooseMenuAction(1, '向右并排显示');
  const paneIds = panes().map((pane) => pane.dataset.paneId);
  await act(async () => {
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'w', ctrlKey: true, cancelable: true }),
    );
  });
  const confirm = [
    ...document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button'),
  ].find((button) => button.textContent?.trim() === '关闭终端');
  if (!confirm) throw new Error('缺少关闭确认操作');
  await act(async () => confirm.click());
  expect(panes().map((pane) => pane.dataset.sessionId)).toEqual([ids[0], '']);
  expect(close).toHaveBeenCalledExactlyOnceWith(ids[1]);
  close.mockClear();
  const empty = panes()[1];
  if (!empty) throw new Error('缺少空窗格');
  vi.spyOn(empty, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 150, 200));
  await chooseMenuAction(1, '在空窗格中显示');
  expect(panes().map((pane) => pane.dataset.sessionId)).toEqual([ids[0], ids[2]]);
  expect(panes().map((pane) => pane.dataset.paneId)).toEqual(paneIds);
  expect(panes()[1]?.dataset.focused).toBe('true');
  expect(create).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
});

it('实测空间不足时并排显示给出提示，保留原布局、焦点和 Session', async () => {
  const { create, close, source } = await renderSessions(2, 290, 600);
  await chooseMenuAction(1, '向右并排显示');
  expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain('空间不足');
  expect(panes()).toHaveLength(1);
  expect(panes()[0]?.dataset.paneId).toBe(source.dataset.paneId);
  expect(panes()[0]?.dataset.sessionId).toBe(source.dataset.sessionId);
  expect(tabs()[0]?.getAttribute('aria-selected')).toBe('true');
  expect(create).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
});
