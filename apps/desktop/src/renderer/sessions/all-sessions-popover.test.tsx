// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { SessionSummary } from '../../preload/preload-api.js';
import { AllSessionsPopover } from './all-sessions-popover.js';

const entries: SessionSummary[] = Array.from({ length: 20 }, (_, index) => ({
  id: `session-${index + 1}`,
  title: '构建日志',
  terminalType: 'Git Bash',
  pty: index === 19 ? 'exited' : 'running',
}));
const select = vi.fn<(session: SessionSummary) => void>();
let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  select.mockClear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function render(
  sessions = entries,
  query = '',
  unseenSessionIds = new Set<string>(),
  sharedSessionIds = new Set<string>(),
): HTMLInputElement {
  act(() => {
    root.render(
      <AllSessionsPopover
        activeSessionId="session-1"
        isShared={(id) => sharedSessionIds.has(id)}
        onClose={vi.fn()}
        onCloseAll={vi.fn()}
        onQueryChange={vi.fn()}
        onSelect={select}
        query={query}
        sessions={sessions}
        unseenSessionIds={unseenSessionIds}
      />,
    );
  });
  const search = container.querySelector('input');
  if (search === null) throw new Error('缺少会话搜索框');
  return search;
}

function press(input: HTMLInputElement, key: string, options: KeyboardEventInit = {}): void {
  act(() => {
    input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...options }));
  });
}

it('共享与新输出、同名后缀和退出码共同保留，装饰图标仍可辨认', () => {
  const sessions: SessionSummary[] = [
    { id: 'first-a1234', title: '日志', terminalType: 'Bash', pty: 'running' },
    { id: 'second-b1234', title: '日志', terminalType: 'Bash', pty: 'failed', exitCode: 23 },
  ];
  const search = render(sessions, '', new Set(['second-b1234']), new Set(['second-b1234']));
  const option = container.querySelectorAll<HTMLElement>('[role="option"]')[1]!;
  expect(option.getAttribute('aria-label')).toBe('日志（ID 后缀 b1234） Bash');
  expect(option.querySelector('.session-all-title')?.textContent).toBe('日志');
  expect(option.querySelector('.session-all-type')?.textContent).toBe('Bash');
  expect(option.querySelector('.session-all-id')?.textContent).toBe('…b1234');
  expect(option.querySelector('.session-all-status')?.textContent).toContain('退出码 23');
  expect(option.querySelector('[aria-label="有新输出"]')).not.toBeNull();
  expect(option.querySelector('[aria-label="已共享到 MCP"]')?.textContent).toBe('已共享');
  expect(option.querySelector('[aria-label="已共享到 MCP"] svg')).not.toBeNull();
  expect(option.querySelector('.session-status-dot')?.getAttribute('aria-label')).toBe(
    '终端已退出，退出码 23',
  );
  press(search, 'ArrowDown');
  press(search, 'Enter');
  expect(select).toHaveBeenCalledExactlyOnceWith(sessions[1]);
});

it('同名的 20 个 Session 中用方向键循环到已退出的末项，提交才切换', () => {
  const search = render();
  const options = container.querySelectorAll('[role="option"]');
  expect(options).toHaveLength(20);
  press(search, 'ArrowUp');
  expect(document.activeElement).toBe(search);
  expect(document.getElementById(search.getAttribute('aria-activedescendant') ?? '')).toBe(
    options[19],
  );
  expect(options[0]?.getAttribute('aria-selected')).toBe('true');
  expect(options[19]?.getAttribute('aria-selected')).toBe('false');
  expect(select).not.toHaveBeenCalled();
  press(search, 'Enter');
  expect(select).toHaveBeenCalledExactlyOnceWith(entries[19]);
});

it.each(['  SESSION-20  ', 'N-20', '已退出', 'EXITED'])(
  '用 %s 定位并选择已退出的 Session',
  (query) => {
    const search = render(entries, query);
    expect(container.querySelectorAll('[role="option"]')).toHaveLength(1);
    press(search, 'Enter');
    expect(select).toHaveBeenCalledExactlyOnceWith(entries[19]);
  },
);

it('按退出码选择同名 Session，保留原值和中文失败状态检索', () => {
  const failed = { ...entries[1]!, pty: 'failed' as const, exitCode: 23 };
  const target = { ...failed, id: 'session-3', exitCode: 7 };
  const sessions = [entries[0]!, failed, target];
  const search = render(sessions, '退出码 7');
  const options = container.querySelectorAll('[role="option"]');
  expect(options).toHaveLength(1);
  expect(options[0]?.textContent).toContain('终端已退出，退出码 7');
  expect(options[0]?.getAttribute('aria-description')).toBe('终端已退出，退出码 7');
  expect(select).not.toHaveBeenCalled();
  press(search, 'Enter');
  expect(select).toHaveBeenCalledExactlyOnceWith(target);
  for (const query of ['失败', ' FAILED ', '已退出']) {
    render(sessions, query);
    expect(container.querySelectorAll('[role="option"]')).toHaveLength(2);
  }
  render(sessions, '启动失败');
  expect(container.querySelector('[role="option"]')).toBeNull();
});

it('希腊字母 Σ 在查询末尾和名称中间仍匹配，回车选择原顺序首项', () => {
  const first: SessionSummary = {
    id: 'one',
    title: 'ΚΟΣΜΟΣ',
    terminalType: 'Bash',
    pty: 'running',
  };
  const search = render([first, { ...first, id: 'two', title: 'ΚΟΣ' }], 'ΚΟΣ');
  press(search, 'Enter');
  expect(select).toHaveBeenCalledExactlyOnceWith(first);
});

it('短词能匹配完整短 ID，忽略其他 ID 的片段', () => {
  const target: SessionSummary = { id: 'abc', title: '本地', terminalType: 'Bash', pty: 'running' };
  const search = render([{ ...target, id: 'xyz-abc' }, target], 'ABC');
  press(search, 'Enter');
  expect(select).toHaveBeenCalledExactlyOnceWith(target);
});

it('按中文状态查找时，当前候选退出后回车不会选中下一项', () => {
  const search = render(entries, '运行中');
  expect(container.querySelectorAll('[role="option"]')).toHaveLength(19);
  render(
    entries.map((item) => (item.id === 'session-1' ? { ...item, pty: 'exited' } : item)),
    '运行中',
  );
  press(search, 'Enter');
  expect(select).not.toHaveBeenCalled();
});

it('同名项的 ID 后缀延长到可区分，筛选后仍能核对目标和关闭按钮', () => {
  const base: SessionSummary = {
    id: 'first-a1234',
    title: '日志',
    terminalType: 'Bash',
    pty: 'running',
  };
  const sessions = [base, { ...base, id: 'other-b1234' }, { ...base, id: 'unique', title: '构建' }];
  render(sessions);
  const options = container.querySelectorAll('[role="option"]');
  expect(options[0]?.textContent).toContain('a1234');
  expect(options[1]?.textContent).toContain('b1234');
  expect(options[2]?.getAttribute('aria-label')).toBe('构建 Bash');
  render(sessions, 'other');
  const option = container.querySelector('[role="option"]');
  expect(option?.textContent).toContain('b1234');
  expect(option?.getAttribute('aria-label')).toContain('b1234');
  expect(
    container.querySelector('button[aria-label^="关闭 日志"]')?.getAttribute('aria-label'),
  ).toContain('b1234');
});

it('候选消失时回车不选择替代项，按方向键重新定位', () => {
  const search = render();
  press(search, 'ArrowDown');
  render(entries.filter(({ id }) => id !== 'session-2'));
  expect(search.hasAttribute('aria-activedescendant')).toBe(false);
  press(search, 'Enter');
  expect(select).not.toHaveBeenCalled();
  press(search, 'ArrowDown');
  press(search, 'Enter');
  expect(select).toHaveBeenCalledExactlyOnceWith(entries[0]);
});

it('同名项仅为有新输出的 Session 提供独立标记及可读说明', () => {
  const search = render(entries, '', new Set(['session-2']));
  const options = container.querySelectorAll('[role="option"]');
  expect(container.querySelectorAll('[aria-label="有新输出"]')).toHaveLength(1);
  expect(options[1]?.getAttribute('aria-description')).toContain('有新输出');
  expect(options[1]?.getAttribute('aria-description')).toContain('终端运行中');
  expect(options[0]?.getAttribute('aria-selected')).toBe('true');
  expect(document.activeElement).toBe(search);
  render();
  expect(container.querySelector('[aria-label="有新输出"]')).toBeNull();
});

it('没有匹配项时方向键和回车不切换 Session', () => {
  const search = render(entries, '没有匹配');
  press(search, 'ArrowUp');
  press(search, 'ArrowDown');
  press(search, 'Enter');
  expect(search.hasAttribute('aria-activedescendant')).toBe(false);
  expect(select).not.toHaveBeenCalled();
});

it('合成中的按键交给输入法，确认文字后另按回车才选择', () => {
  const search = render();
  press(search, 'ArrowDown', { isComposing: true });
  press(search, 'Enter', { isComposing: true });
  press(search, 'ArrowUp', { keyCode: 229 });
  press(search, 'Enter', { keyCode: 229 });
  press(search, 'Process');
  expect(select).not.toHaveBeenCalled();
  press(search, 'Enter');
  expect(select).toHaveBeenCalledExactlyOnceWith(entries[0]);
});
