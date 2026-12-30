// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { SessionSummary } from '../../preload/preload-api.js';
import { SessionOverview } from './session-overview.js';

const entries: SessionSummary[] = Array.from({ length: 20 }, (_, index) => ({
  id: 'session-' + String(index + 1),
  title: '构建日志',
  terminalType: 'Git Bash',
  pty: index === 19 ? 'exited' : 'running',
}));
const select = vi.fn<(sessionId: string) => void>();
const openMenu = vi.fn<(sessionId: string, x: number, y: number) => void>();
const requestCloseSelected = vi.fn<(ids: readonly string[], trigger: HTMLButtonElement) => void>();
const close = vi.fn<() => void>();
let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  select.mockClear();
  openMenu.mockClear();
  requestCloseSelected.mockClear();
  close.mockClear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function renderOverview({
  sessions = entries,
  activeSessionId = entries[0]?.id,
  sharedSessionIds = new Set<string>(),
  unseenSessionIds = new Set<string>(),
}: {
  sessions?: SessionSummary[];
  activeSessionId?: string;
  sharedSessionIds?: ReadonlySet<string>;
  unseenSessionIds?: ReadonlySet<string>;
} = {}): void {
  act(() => {
    root.render(
      <SessionOverview
        activeSessionId={activeSessionId}
        onClose={close}
        onOpenMenu={openMenu}
        onRequestCloseSelected={requestCloseSelected}
        onSelect={select}
        sessions={sessions}
        sharedSessionIds={sharedSessionIds}
        unseenSessionIds={unseenSessionIds}
      />,
    );
  });
}

function searchInput(): HTMLInputElement {
  const input = container.querySelector<HTMLInputElement>(
    '[role="combobox"][aria-label="搜索总览会话"]',
  );
  if (input === null) throw new Error('缺少总览搜索框');
  return input;
}

function options(): HTMLButtonElement[] {
  return [...container.querySelectorAll<HTMLButtonElement>('[role="option"]')];
}

function typeQuery(value: string): void {
  const input = searchInput();
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (setValue === undefined) throw new Error('缺少原生输入入口');
  act(() => {
    setValue.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function filterButton(label: string): HTMLButtonElement {
  const button = [...container.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')].find(
    (candidate) => candidate.textContent?.startsWith(label),
  );
  if (button === undefined) throw new Error('缺少会话条件 ' + label);
  return button;
}

function chooseFilter(label: string): void {
  act(() => filterButton(label).click());
}

function press(key: string, init: KeyboardEventInit = {}): void {
  act(() => {
    searchInput().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));
  });
}

function labelledButton(label: string): HTMLButtonElement {
  const button = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    (candidate) => (candidate.getAttribute('aria-label') ?? candidate.textContent) === label,
  );
  if (button === undefined) throw new Error('缺少按钮 ' + label);
  return button;
}

function checkbox(label: string): HTMLInputElement {
  const input = [...container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find(
    (candidate) => candidate.getAttribute('aria-label') === label,
  );
  if (input === undefined) throw new Error('缺少复选框 ' + label);
  return input;
}

it('仅在多选时勾选同名的第 2、5、8 项，关闭已选仅请求确认对应完整 ID', () => {
  const sessions = entries.map((session, index) =>
    index < 10 ? { ...session, pty: 'exited' as const } : session,
  );
  renderOverview({
    sessions,
    activeSessionId: 'session-11',
    sharedSessionIds: new Set(['session-5']),
    unseenSessionIds: new Set(['session-2']),
  });
  chooseFilter('已结束');
  expect(container.querySelector('input[type="checkbox"]')).toBeNull();
  act(() => labelledButton('多选').click());
  const trigger = labelledButton('关闭已选');
  expect(trigger.disabled).toBe(true);
  const candidate = searchInput().getAttribute('aria-activedescendant');
  for (const id of ['session-8', 'session-2', 'session-5']) {
    const input = checkbox('勾选 构建日志 ' + id);
    act(() => input.click());
    expect(input.checked).toBe(true);
  }
  expect(container.querySelector('[role="status"]')?.textContent).toContain('已选 3');
  expect(searchInput().getAttribute('aria-activedescendant')).toBe(candidate);
  expect(options()[1]?.getAttribute('aria-description')).toContain('有新输出');
  expect(options()[4]?.getAttribute('aria-description')).toContain('已共享到 MCP');
  expect(select).not.toHaveBeenCalled();
  expect(openMenu).not.toHaveBeenCalled();
  expect(requestCloseSelected).not.toHaveBeenCalled();
  act(() => trigger.click());
  expect(requestCloseSelected).toHaveBeenCalledExactlyOnceWith(
    ['session-2', 'session-5', 'session-8'],
    trigger,
  );
});

it('筛选隐藏的勾选仍计入确认，改名和退出保留勾选，移除和重启只留下未完成项', () => {
  renderOverview({ sharedSessionIds: new Set(['session-5']) });
  act(() => labelledButton('多选').click());
  act(() => checkbox('勾选 构建日志 session-2').click());
  act(() => checkbox('勾选 构建日志 session-8').click());
  chooseFilter('已共享');
  act(() => checkbox('勾选 构建日志 session-5').click());
  const status = container.querySelector('[role="status"]');
  expect(status?.textContent).toContain('已选 3（筛选隐藏 2）');
  typeQuery('无匹配');
  expect(status?.textContent).toContain('已选 3（筛选隐藏 3）');
  const trigger = labelledButton('关闭已选');
  act(() => trigger.click());
  expect(requestCloseSelected).toHaveBeenCalledExactlyOnceWith(
    ['session-2', 'session-5', 'session-8'],
    trigger,
  );
  act(() => labelledButton('重置筛选').click());
  expect(checkbox('勾选 构建日志 session-8').checked).toBe(true);
  renderOverview({
    sessions: [
      { ...entries[4]!, title: '保留日志', pty: 'exited' },
      { ...entries[7]!, id: 'restarted-8' },
      { ...entries[1]!, id: 'new-2' },
    ],
  });
  expect(status?.textContent).toContain('已选 1（筛选隐藏 0）');
  expect(checkbox('勾选 保留日志 session-5').checked).toBe(true);
  expect(checkbox('勾选 构建日志 restarted-8').checked).toBe(false);
  expect(checkbox('勾选 构建日志 new-2').checked).toBe(false);
  expect(requestCloseSelected).toHaveBeenCalledTimes(1);
  act(() => trigger.click());
  expect(requestCloseSelected).toHaveBeenNthCalledWith(2, ['session-5'], trigger);
  renderOverview({ sessions: [] });
  expect(trigger.disabled).toBe(true);
  renderOverview();
  expect(status?.textContent).toContain('已选 0（筛选隐藏 0）');
});

it('多选时键盘切换、行菜单和勾选互相独立，清空、退出和关闭总览不请求关闭会话', () => {
  renderOverview();
  act(() => labelledButton('多选').click());
  typeQuery('session-2');
  const input = checkbox('勾选 构建日志 session-2');
  act(() => input.click());
  press('ArrowDown');
  press('Enter');
  expect(select).toHaveBeenCalledExactlyOnceWith('session-20');
  act(() => labelledButton('会话操作 构建日志（ID 后缀 on-2）').click());
  expect(openMenu).toHaveBeenCalledExactlyOnceWith(
    'session-2',
    expect.any(Number),
    expect.any(Number),
  );
  expect(input.checked).toBe(true);
  act(() => labelledButton('清空').focus());
  act(() => labelledButton('清空').click());
  expect(input.checked).toBe(false);
  expect(labelledButton('关闭已选').disabled).toBe(true);
  expect(document.activeElement).toBe(searchInput());
  act(() => input.click());
  act(() => labelledButton('退出多选').click());
  expect(container.querySelector('input[type="checkbox"]')).toBeNull();
  expect(searchInput().value).toBe('session-2');
  act(() => labelledButton('多选').click());
  const next = checkbox('勾选 构建日志 session-2');
  expect(next.checked).toBe(false);
  act(() => next.click());
  act(() => next.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  expect(close).toHaveBeenCalledExactlyOnceWith();
  expect(requestCloseSelected).not.toHaveBeenCalled();
});

it('持续列出二十个同名 Session，明确选择完整 ID 后保留总览', () => {
  renderOverview();
  expect(container.querySelector('aside[aria-label="会话总览"]')).not.toBeNull();
  expect(document.activeElement).toBe(searchInput());
  expect(options()).toHaveLength(20);
  expect(options()[0]?.getAttribute('aria-selected')).toBe('true');
  expect(options()[19]?.getAttribute('aria-label')).toContain('n-20');
  expect(options()[19]?.textContent).toContain('已退出');
  expect(select).not.toHaveBeenCalled();
  act(() => options()[19]?.click());
  expect(select).toHaveBeenCalledExactlyOnceWith('session-20');
  expect(container.querySelector('aside[aria-label="会话总览"]')).not.toBeNull();
  expect(close).not.toHaveBeenCalled();
});

it('总览同名终态项同时显示 Sharing、新输出与退出码，Sharing 保留纯文字', () => {
  const sessions: SessionSummary[] = [
    { id: 'first-a1234', title: '日志', terminalType: 'Bash', pty: 'running' },
    { id: 'second-b1234', title: '日志', terminalType: 'Bash', pty: 'failed', exitCode: 23 },
  ];
  renderOverview({
    sessions,
    sharedSessionIds: new Set(['second-b1234']),
    unseenSessionIds: new Set(['second-b1234']),
  });
  const option = options()[1]!;
  expect(option.getAttribute('aria-label')).toBe('日志（ID 后缀 b1234） Bash');
  expect(option.querySelector('.session-all-title')?.textContent).toBe('日志');
  expect(option.querySelector('.session-all-type')?.textContent).toBe('Bash');
  expect(option.querySelector('.session-all-id')?.textContent).toBe('…b1234');
  expect(option.querySelector('.session-all-status')?.textContent).toContain('退出码 23');
  expect(option.querySelector('[aria-label="有新输出"]')).not.toBeNull();
  expect(option.querySelector('[aria-label="已共享到 MCP"]')?.textContent).toBe('已共享');
  expect(option.querySelector('[aria-label="已共享到 MCP"] svg')).toBeNull();
  expect(option.getAttribute('aria-description')).toBe(
    '终端已退出，退出码 23，有新输出，已共享到 MCP',
  );
  act(() => option.click());
  expect(select).toHaveBeenCalledExactlyOnceWith('second-b1234');
});

it('非活动同名项的菜单只操作对应 ID，关闭总览只回调关闭', () => {
  renderOverview({ unseenSessionIds: new Set(['session-20']) });
  const target = labelledButton('会话操作 构建日志（ID 后缀 n-20）');
  expect(target.getAttribute('aria-haspopup')).toBe('menu');
  act(() => target.click());
  expect(openMenu).toHaveBeenCalledExactlyOnceWith(
    'session-20',
    expect.any(Number),
    expect.any(Number),
  );
  expect(select).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  expect(options()[0]?.getAttribute('aria-selected')).toBe('true');
  expect(container.querySelectorAll('[aria-label="有新输出"]')).toHaveLength(1);
  act(() => labelledButton('关闭会话总览').click());
  expect(close).toHaveBeenCalledExactlyOnceWith();
  expect(select).not.toHaveBeenCalled();
});

it('输入原有名称、类型、状态和 ID 查询，保留短 ID 与希腊字母兼容性', () => {
  const sessions: SessionSummary[] = [
    { id: 'xyz-abc', title: '本地', terminalType: 'Bash', pty: 'running' },
    { id: 'abc', title: '短标识', terminalType: 'Bash', pty: 'running' },
    { id: 'greek-main', title: 'ΚΟΣΜΟΣ', terminalType: 'Zsh', pty: 'running' },
    {
      id: 'failed-0023',
      title: '结束',
      terminalType: 'PowerShell',
      pty: 'failed',
      exitCode: 23,
    },
  ];
  renderOverview({ sessions });
  const cases: [string, string[]][] = [
    ['ΚΟΣ', ['ΚΟΣΜΟΣ Zsh']],
    ['ABC', ['短标识 Bash']],
    ['  FAILED-0023  ', ['结束 PowerShell']],
    ['0023', ['结束 PowerShell']],
    ['powershell', ['结束 PowerShell']],
    ['失败', ['结束 PowerShell']],
    ['退出码 23', ['结束 PowerShell']],
    ['运行中', ['本地 Bash', '短标识 Bash', 'ΚΟΣΜΟΣ Zsh']],
    ['没有匹配', []],
    ['', ['本地 Bash', '短标识 Bash', 'ΚΟΣΜΟΣ Zsh', '结束 PowerShell']],
  ];
  for (const [query, labels] of cases) {
    typeQuery(query);
    expect(options().map((option) => option.getAttribute('aria-label'))).toEqual(labels);
  }
  expect(select).not.toHaveBeenCalled();
});

it('把新输出、Sharing 和 PTY 条件与查询组合，数量取自全部 Session', () => {
  renderOverview({
    sharedSessionIds: new Set(['session-2', 'session-20', '不存在']),
    unseenSessionIds: new Set(['session-19', 'session-20', '不存在']),
  });
  expect(filterButton('全部').textContent).toBe('全部 20');
  expect(filterButton('新输出').textContent).toBe('新输出 2');
  expect(filterButton('已共享').textContent).toBe('已共享 2');
  expect(filterButton('运行中').textContent).toBe('运行中 19');
  expect(filterButton('已结束').textContent).toBe('已结束 1');
  chooseFilter('新输出');
  expect(filterButton('新输出').getAttribute('aria-pressed')).toBe('true');
  expect(options().map((option) => option.getAttribute('aria-label'))).toEqual([
    '构建日志（ID 后缀 n-19） Git Bash',
    '构建日志（ID 后缀 n-20） Git Bash',
  ]);
  expect(container.querySelectorAll('[aria-label="有新输出"]')).toHaveLength(2);
  expect(options()[1]?.getAttribute('aria-description')).toContain('已共享到 MCP');
  typeQuery('SESSION-20');
  expect(options()).toHaveLength(1);
  expect(filterButton('新输出').textContent).toBe('新输出 2');
  typeQuery('');
  expect(options()).toHaveLength(2);
  expect(filterButton('新输出').getAttribute('aria-pressed')).toBe('true');
  chooseFilter('已共享');
  expect(options()).toHaveLength(2);
  expect(options()[0]?.getAttribute('aria-label')).toContain('on-2');
  chooseFilter('已结束');
  expect(options()).toHaveLength(1);
  expect(options()[0]?.textContent).toContain('已退出');
  chooseFilter('运行中');
  expect(options()).toHaveLength(19);
  chooseFilter('全部');
  expect(options()).toHaveLength(20);
  expect(options()[0]?.getAttribute('aria-label')).toContain('on-1');
  expect(select).not.toHaveBeenCalled();
  expect(openMenu).not.toHaveBeenCalled();
});

it('键盘候选与当前 Session 分开，循环浏览后 Enter 才确认完整 ID', () => {
  renderOverview({ activeSessionId: 'session-2' });
  const search = searchInput();
  const candidate = (): Element | null =>
    document.getElementById(search.getAttribute('aria-activedescendant') ?? '');
  expect(candidate()).toBe(options()[1]);
  expect(options()[1]?.getAttribute('aria-selected')).toBe('true');
  press('ArrowUp');
  expect(candidate()).toBe(options()[0]);
  expect(options()[1]?.getAttribute('aria-selected')).toBe('true');
  expect(options()[0]?.getAttribute('data-highlighted')).toBe('true');
  press('ArrowUp');
  expect(candidate()).toBe(options()[19]);
  expect(document.activeElement).toBe(search);
  expect(select).not.toHaveBeenCalled();
  press('Enter');
  expect(select).toHaveBeenCalledExactlyOnceWith('session-20');
  typeQuery('运行中');
  expect(candidate()).toBe(options()[0]);
  chooseFilter('运行中');
  expect(candidate()).toBe(options()[0]);
  expect(close).not.toHaveBeenCalled();
});

it('输入法候选按键与长按 Enter 不触发选择，独立确认才选择', () => {
  renderOverview();
  const originalCandidate = searchInput().getAttribute('aria-activedescendant');
  press('ArrowDown', { isComposing: true });
  press('Enter', { isComposing: true });
  press('ArrowUp', { keyCode: 229 });
  press('Enter', { keyCode: 229 });
  press('Process');
  press('Enter', { repeat: true });
  expect(select).not.toHaveBeenCalled();
  expect(searchInput().getAttribute('aria-activedescendant')).toBe(originalCandidate);
  press('ArrowDown');
  press('Enter');
  expect(select).toHaveBeenCalledExactlyOnceWith('session-2');
  expect(close).not.toHaveBeenCalled();
});

it('总览内非组合态 Escape 关闭并阻止冒泡，输入法 Escape 保留', () => {
  renderOverview();
  let propagated = 0;
  const observeKey = (): void => {
    propagated += 1;
  };
  document.addEventListener('keydown', observeKey);
  try {
    const composing = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
      isComposing: true,
    });
    act(() => searchInput().dispatchEvent(composing));
    expect(composing.defaultPrevented).toBe(false);
    expect(close).not.toHaveBeenCalled();
    expect(propagated).toBe(1);
    propagated = 0;
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    act(() => labelledButton('关闭会话总览').dispatchEvent(escape));
    expect(close).toHaveBeenCalledExactlyOnceWith();
    expect(escape.defaultPrevented).toBe(true);
    expect(propagated).toBe(0);
    expect(select).not.toHaveBeenCalled();
  } finally {
    document.removeEventListener('keydown', observeKey);
  }
});

it('零会话与无匹配结果可辨，重置同时清除查询和条件并恢复搜索', () => {
  renderOverview({ sessions: [] });
  expect(container.textContent).toContain('暂无终端会话');
  expect(searchInput().placeholder).toBe('搜索会话名称、类型、状态或 ID（至少 4 位）');
  expect(options()).toHaveLength(0);
  press('ArrowUp');
  press('ArrowDown');
  press('Enter');
  expect(select).not.toHaveBeenCalled();
  renderOverview({ sessions: [entries[0]!] });
  chooseFilter('已结束');
  typeQuery('没有匹配');
  expect(container.textContent).toContain('没有匹配的会话');
  expect(options()).toHaveLength(0);
  act(() => labelledButton('重置筛选').click());
  expect(searchInput().value).toBe('');
  expect(filterButton('全部').getAttribute('aria-pressed')).toBe('true');
  expect(options()).toHaveLength(1);
  expect(document.activeElement).toBe(searchInput());
  press('Enter');
  expect(select).toHaveBeenCalledExactlyOnceWith('session-1');
});

it('实时移除和提示清除使候选失效，只有重新浏览才确认其余目标', () => {
  renderOverview({ unseenSessionIds: new Set(['session-2', 'session-3']) });
  chooseFilter('新输出');
  press('Enter');
  expect(select).toHaveBeenCalledExactlyOnceWith('session-2');
  renderOverview({
    activeSessionId: 'session-2',
    unseenSessionIds: new Set(['session-3']),
  });
  expect(options()).toHaveLength(1);
  expect(options()[0]?.getAttribute('aria-selected')).toBe('false');
  expect(searchInput().getAttribute('aria-activedescendant')).toBeNull();
  expect(container.querySelector('[data-highlighted="true"]')).toBeNull();
  press('Enter');
  expect(select).toHaveBeenCalledTimes(1);
  expect(filterButton('新输出').getAttribute('aria-pressed')).toBe('true');
  press('ArrowDown');
  expect(options()[0]?.getAttribute('data-highlighted')).toBe('true');
  press('Enter');
  expect(select).toHaveBeenNthCalledWith(2, 'session-3');
  renderOverview({
    sessions: entries.filter((session) => session.id !== 'session-3'),
    activeSessionId: 'session-2',
    unseenSessionIds: new Set(['session-3', 'session-4']),
  });
  expect(filterButton('新输出').textContent).toBe('新输出 1');
  expect(searchInput().getAttribute('aria-activedescendant')).toBeNull();
  press('Enter');
  expect(select).toHaveBeenCalledTimes(2);
  expect(close).not.toHaveBeenCalled();
  expect(openMenu).not.toHaveBeenCalled();
});

it('摘要变更实时同步 Sharing、PTY 计数和退出码而不隐式选择', () => {
  renderOverview({ sharedSessionIds: new Set(['session-2']) });
  chooseFilter('已共享');
  expect(options()).toHaveLength(1);
  renderOverview({ sharedSessionIds: new Set(['session-3', 'session-4']) });
  expect(filterButton('已共享').textContent).toBe('已共享 2');
  expect(options()).toHaveLength(2);
  expect(searchInput().getAttribute('aria-activedescendant')).toBeNull();
  const updated: SessionSummary[] = [
    { ...entries[0]!, pty: 'starting' },
    { ...entries[1]!, pty: 'interrupted' },
    { ...entries[2]!, pty: 'failed' },
    { ...entries[3]!, title: '发布完成', pty: 'failed', exitCode: 13 },
    ...entries.slice(4),
  ];
  renderOverview({ sessions: updated, sharedSessionIds: new Set(['session-3', 'session-4']) });
  expect(filterButton('运行中').textContent).toBe('运行中 15');
  expect(filterButton('已结束').textContent).toBe('已结束 4');
  expect(options()[1]?.textContent).toContain('发布完成');
  expect(options()[1]?.textContent).toContain('退出码 13');
  typeQuery('13');
  expect(options()).toHaveLength(1);
  chooseFilter('运行中');
  expect(options()).toHaveLength(0);
  typeQuery('');
  expect(options()).toHaveLength(15);
  expect(select).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
});
