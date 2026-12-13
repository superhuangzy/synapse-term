import { describe, expect, it } from 'vitest';

import { findPaneInDirection, type PaneRect } from './pane-focus.js';

function rect(paneId: string, left: number, top: number, width: number, height: number): PaneRect {
  return { paneId, left, top, right: left + width, bottom: top + height };
}

describe('findPaneInDirection', () => {
  const left = rect('left', 0, 0, 400, 300);
  const right = rect('right', 406, 0, 400, 300);

  it('从左侧窗格向 ArrowRight 选择右侧窗格', () => {
    expect(findPaneInDirection(left, [left, right], 'right')).toBe('right');
    expect(findPaneInDirection(right, [left, right], 'left')).toBe('left');
  });

  it('没有对应方向窗格时返回 undefined', () => {
    expect(findPaneInDirection(right, [left, right], 'right')).toBeUndefined();
    expect(findPaneInDirection(left, [left, right], 'left')).toBeUndefined();
  });

  it('上下布局按垂直方向选择相邻窗格', () => {
    const top = rect('top', 0, 0, 400, 300);
    const bottom = rect('bottom', 0, 306, 400, 300);
    expect(findPaneInDirection(top, [top, bottom], 'down')).toBe('bottom');
    expect(findPaneInDirection(bottom, [top, bottom], 'up')).toBe('top');
  });

  it('嵌套布局中优先选择主方向距离更近且次方向偏移更小的窗格', () => {
    const wideLeft = rect('wide-left', 0, 0, 500, 600);
    const rightTop = rect('right-top', 506, 0, 400, 300);
    const rightBottom = rect('right-bottom', 506, 306, 400, 294);

    expect(findPaneInDirection(wideLeft, [wideLeft, rightTop, rightBottom], 'right')).toBe(
      'right-top',
    );
    expect(findPaneInDirection(rightTop, [wideLeft, rightTop, rightBottom], 'down')).toBe(
      'right-bottom',
    );
    expect(findPaneInDirection(rightBottom, [wideLeft, rightTop, rightBottom], 'up')).toBe(
      'right-top',
    );
    expect(findPaneInDirection(rightTop, [wideLeft, rightTop, rightBottom], 'left')).toBe(
      'wide-left',
    );
  });

  it('主方向距离相同时选择次方向偏移更小的窗格', () => {
    const center = rect('center', 0, 0, 300, 300);
    const aligned = rect('aligned', 400, 0, 300, 300);
    const diagonal = rect('diagonal', 400, 400, 300, 300);
    expect(findPaneInDirection(center, [center, diagonal, aligned], 'right')).toBe('aligned');
  });

  it('只有一个窗格时任何方向都没有目标', () => {
    expect(findPaneInDirection(left, [left], 'right')).toBeUndefined();
  });
});
