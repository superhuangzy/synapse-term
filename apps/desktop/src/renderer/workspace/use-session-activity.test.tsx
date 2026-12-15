// @vitest-environment jsdom
import { act, useLayoutEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { SessionSummary } from '../../preload/preload-api.js';
import { createPaneLeaf } from './layout/pane-tree.js';
import { useSessionActivity } from './use-session-activity.js';

const sessions: SessionSummary[] = ['A', 'B', 'C'].map((id) => ({
  id,
  title: '同名',
  terminalType: 'Zsh',
  pty: 'running',
}));
const panes = [createPaneLeaf('left', 'A'), createPaneLeaf('right', 'B')];
let root: Root;
let activity: ReturnType<typeof useSessionActivity>;
const changes = vi.fn();

function Workspace({ items = sessions, leaves = panes }) {
  const value = useSessionActivity(items, leaves);
  useLayoutEffect(() => {
    activity = value;
  });
  useLayoutEffect(() => {
    changes([...value.unseenSessionIds]);
  }, [value.unseenSessionIds]);
  return null;
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.createElement('div'));
  changes.mockClear();
  act(() => root.render(<Workspace />));
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

it('两个可见窗格不提示，隐藏 Session 千段输出只标记一次，显示后可再次提示', () => {
  const output = activity.markSessionOutput;
  act(() => {
    output('A');
    output('B');
    output('尚未创建');
  });
  expect(changes.mock.calls).toEqual([[[]]]);
  for (let i = 0; i < 1_000; i++) act(() => output('C'));
  expect(changes.mock.calls).toEqual([[[]], [['C']]]);
  act(() =>
    root.render(<Workspace leaves={[createPaneLeaf('left', 'C'), createPaneLeaf('right', 'B')]} />),
  );
  expect(activity.unseenSessionIds.size).toBe(0);
  act(() => output('C'));
  act(() => root.render(<Workspace />));
  expect(activity.unseenSessionIds.size).toBe(0);
  act(() => output('C'));
  expect([...activity.unseenSessionIds]).toEqual(['C']);
});

it('早到首帧和历史初始化不产生提示，移除、替换和重载清除旧标记', () => {
  const replacement: SessionSummary = {
    id: 'D',
    title: '同名',
    terminalType: 'Zsh',
    pty: 'running',
  };
  const items = [...sessions.slice(0, 2), replacement];
  act(() => activity.markSessionOutput('C'));
  act(() => activity.markSessionOutput('D'));
  act(() => root.render(<Workspace items={items} />));
  expect(activity.unseenSessionIds.size).toBe(0);
  act(() => activity.markSessionOutput('C'));
  expect(activity.unseenSessionIds.size).toBe(0);
  act(() => activity.markSessionOutput('D'));
  expect([...activity.unseenSessionIds]).toEqual(['D']);
  act(() => root.render(<Workspace key="reloaded" items={items} />));
  expect(activity.unseenSessionIds.size).toBe(0);
});

it('多项同时产生输出后只清除重新显示的 Session', () => {
  act(() => root.render(<Workspace leaves={[createPaneLeaf('left', 'A')]} />));
  act(() => {
    activity.markSessionOutput('B');
    activity.markSessionOutput('C');
  });
  expect([...activity.unseenSessionIds]).toEqual(['B', 'C']);
  act(() => root.render(<Workspace />));
  expect([...activity.unseenSessionIds]).toEqual(['C']);
});
