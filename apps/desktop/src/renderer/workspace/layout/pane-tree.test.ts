import { describe, expect, it } from 'vitest';

import {
  MAX_PANE_RATIO,
  MIN_PANE_RATIO,
  bindSession,
  clampPaneRatio,
  closePane,
  collectLeaves,
  createPaneLeaf,
  findPane,
  findPaneAfterClose,
  findSessionPane,
  replaceSessionBinding,
  retainSessionBindings,
  setSplitRatio,
  splitPane,
  type LayoutNode,
  type PaneLeaf,
} from './pane-tree.js';

function pane(paneId: string, sessionId?: string): PaneLeaf {
  return createPaneLeaf(paneId, sessionId);
}

function row(first: LayoutNode, second: LayoutNode, ratio = 0.5): LayoutNode {
  return { type: 'split', direction: 'row', ratio, first, second };
}

function column(first: LayoutNode, second: LayoutNode, ratio = 0.5): LayoutNode {
  return { type: 'split', direction: 'column', ratio, first, second };
}

describe('splitPane', () => {
  it('把指定叶子替换为 split 节点，原叶子与原 Session 保持不变', () => {
    const before = pane('pane-1', 'session-1');
    const next = splitPane(before, 'pane-1', 'row', pane('pane-2', 'session-2'));

    expect(next).toEqual({
      type: 'split',
      direction: 'row',
      ratio: 0.5,
      first: pane('pane-1', 'session-1'),
      second: pane('pane-2', 'session-2'),
    });
    expect(before).toEqual(pane('pane-1', 'session-1'));
  });

  it('在嵌套布局中只替换命中的叶子', () => {
    const before = row(pane('pane-1', 'session-1'), column(pane('pane-2'), pane('pane-3')));
    const next = splitPane(before, 'pane-3', 'column', pane('pane-4', 'session-4'), 0.35);

    expect(next).toEqual(
      row(
        pane('pane-1', 'session-1'),
        column(pane('pane-2'), {
          type: 'split',
          direction: 'column',
          ratio: 0.35,
          first: pane('pane-3'),
          second: pane('pane-4', 'session-4'),
        }),
      ),
    );
  });

  it('找不到目标窗格时返回原树', () => {
    const before = row(pane('pane-1'), pane('pane-2'));
    expect(splitPane(before, 'missing', 'row', pane('pane-3'))).toBe(before);
  });

  it('新 Session 已存在于其他窗格时从原窗格移除，保持一会话一窗格', () => {
    const before = row(pane('pane-1', 'session-1'), pane('pane-2', 'session-2'));
    const next = splitPane(before, 'pane-1', 'row', pane('pane-3', 'session-2'));

    const leaves = collectLeaves(next);
    expect(leaves.filter((leaf) => leaf.sessionId === 'session-2')).toHaveLength(1);
    expect(leaves.find((leaf) => leaf.paneId === 'pane-3')?.sessionId).toBe('session-2');
  });

  it('比例被限制在允许范围内', () => {
    const next = splitPane(pane('pane-1'), 'pane-1', 'row', pane('pane-2'), 1);
    expect(next.type).toBe('split');
    if (next.type === 'split') expect(next.ratio).toBe(MAX_PANE_RATIO);
  });
});

describe('closePane', () => {
  it('关闭左右布局中的一个窗格后由兄弟节点填充空间', () => {
    const before = row(pane('pane-1'), pane('pane-2'));
    expect(closePane(before, 'pane-1')).toEqual(pane('pane-2'));
    expect(closePane(before, 'pane-2')).toEqual(pane('pane-1'));
  });

  it('关闭嵌套窗格时逐层折叠父节点', () => {
    const before = row(
      pane('pane-1'),
      column(
        {
          type: 'split',
          direction: 'row',
          ratio: 0.5,
          first: pane('pane-2'),
          second: pane('pane-3'),
        },
        pane('pane-4'),
        0.3,
      ),
    );
    expect(closePane(before, 'pane-3')).toEqual(
      row(pane('pane-1'), column(pane('pane-2'), pane('pane-4'), 0.3)),
    );
    expect(closePane(before, 'pane-2')).toEqual(
      row(pane('pane-1'), column(pane('pane-3'), pane('pane-4'), 0.3)),
    );
  });

  it('关闭最后一个窗格返回 undefined', () => {
    expect(closePane(pane('pane-1', 'session-1'), 'pane-1')).toBeUndefined();
  });

  it('找不到目标窗格时返回原树', () => {
    const before = row(pane('pane-1'), pane('pane-2'));
    expect(closePane(before, 'missing')).toBe(before);
  });
});

it('从接管区域的左上方选择首个叶子，空窗格也可接焦', () => {
  const topLeft = pane('pane-2');
  const layout = row(
    pane('pane-1', 'session-1'),
    column(row(column(topLeft, pane('pane-3')), pane('pane-4')), pane('pane-5')),
  );

  expect(findPaneAfterClose(layout, 'pane-5')).toBe(topLeft);
  expect(findPaneAfterClose(layout, 'missing')).toBeUndefined();
  expect(findPaneAfterClose(topLeft, 'pane-2')).toBeUndefined();
});

describe('bindSession', () => {
  it('绑定 Session 到窗格并清除原绑定', () => {
    const before = pane('pane-1');
    expect(bindSession(before, 'pane-1', 'session-1')).toEqual(pane('pane-1', 'session-1'));
  });

  it('同一 Session 只能出现在一个窗格：绑定到新窗格时从旧窗格移除', () => {
    const before = row(pane('pane-1', 'session-1'), pane('pane-2'));
    const next = bindSession(before, 'pane-2', 'session-1');

    expect(collectLeaves(next)).toEqual([pane('pane-1'), pane('pane-2', 'session-1')]);
  });

  it('传入 undefined 清除窗格绑定', () => {
    const before = row(pane('pane-1', 'session-1'), pane('pane-2'));
    expect(bindSession(before, 'pane-1', undefined)).toEqual(row(pane('pane-1'), pane('pane-2')));
  });

  it('绑定的 Session 与当前一致时返回原树', () => {
    const before = row(pane('pane-1', 'session-1'), pane('pane-2'));
    expect(bindSession(before, 'pane-1', 'session-1')).toBe(before);
  });

  it('找不到目标窗格时返回原树', () => {
    const before = row(pane('pane-1'), pane('pane-2'));
    expect(bindSession(before, 'missing', 'session-1')).toBe(before);
  });
});

describe('findPane / findSessionPane / collectLeaves', () => {
  const layout = row(
    pane('pane-1', 'session-1'),
    column(pane('pane-2'), pane('pane-3', 'session-3')),
  );

  it('按 paneId 查找窗格', () => {
    expect(findPane(layout, 'pane-3')).toEqual(pane('pane-3', 'session-3'));
    expect(findPane(layout, 'missing')).toBeUndefined();
  });

  it('按 sessionId 查找已绑定窗格', () => {
    expect(findSessionPane(layout, 'session-3')?.paneId).toBe('pane-3');
    expect(findSessionPane(layout, 'session-2')).toBeUndefined();
  });

  it('按树的视觉顺序收集叶子', () => {
    expect(collectLeaves(layout).map((leaf) => leaf.paneId)).toEqual([
      'pane-1',
      'pane-2',
      'pane-3',
    ]);
  });
});

describe('setSplitRatio', () => {
  const layout = row(pane('pane-1'), column(pane('pane-2'), pane('pane-3'), 0.4), 0.6);

  it('按路径更新对应分隔条比例并限制范围', () => {
    const next = setSplitRatio(layout, ['second'], 0.9);
    expect(next.type).toBe('split');
    if (next.type === 'split' && next.second.type === 'split') {
      expect(next.second.ratio).toBe(MAX_PANE_RATIO);
    } else {
      throw new Error('结构不符合预期');
    }
  });

  it('空路径更新根分隔条比例', () => {
    const next = setSplitRatio(layout, [], 0.3);
    expect(next.type).toBe('split');
    if (next.type === 'split') expect(next.ratio).toBe(0.3);
  });

  it('路径无效时返回原树', () => {
    expect(setSplitRatio(layout, ['second', 'first', 'first'], 0.5)).toBe(layout);
    expect(setSplitRatio(layout, ['first'], 0.5)).toBe(layout);
  });

  it('比例未变化时返回原树', () => {
    expect(setSplitRatio(layout, ['second'], 0.4)).toBe(layout);
  });
});

describe('retainSessionBindings / replaceSessionBinding', () => {
  const layout = row(
    pane('pane-1', 'session-1'),
    column(pane('pane-2', 'session-2'), pane('pane-3')),
  );

  it('清除已关闭 Session 的绑定', () => {
    const next = retainSessionBindings(layout, new Set(['session-1']));
    expect(collectLeaves(next)).toEqual([
      pane('pane-1', 'session-1'),
      pane('pane-2'),
      pane('pane-3'),
    ]);
  });

  it('没有失效绑定时返回原树', () => {
    expect(retainSessionBindings(layout, new Set(['session-1', 'session-2']))).toBe(layout);
  });

  it('重启后用新 Session 替换旧绑定', () => {
    const next = replaceSessionBinding(layout, 'session-2', 'session-9');
    expect(findSessionPane(next, 'session-2')).toBeUndefined();
    expect(findSessionPane(next, 'session-9')?.paneId).toBe('pane-2');
  });

  it('旧 Session 未绑定时返回原树', () => {
    expect(replaceSessionBinding(layout, 'session-9', 'session-10')).toBe(layout);
  });
});

describe('clampPaneRatio', () => {
  it('限制比例在 0.2–0.8', () => {
    expect(clampPaneRatio(0.1)).toBe(MIN_PANE_RATIO);
    expect(clampPaneRatio(0.9)).toBe(MAX_PANE_RATIO);
    expect(clampPaneRatio(0.5)).toBe(0.5);
    expect(clampPaneRatio(Number.NaN)).toBe(0.5);
  });
});
