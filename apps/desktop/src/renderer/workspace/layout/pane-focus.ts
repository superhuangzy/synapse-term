/**
 * 方向焦点：按窗格 DOM 矩形的中心点与距离选择相邻窗格。
 * 视觉顺序由实际渲染矩形决定，不依赖布局树的遍历顺序。
 */
export type PaneFocusDirection = 'left' | 'right' | 'up' | 'down';

export interface PaneRect {
  paneId: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const EPSILON = 1;
const TRANSVERSE_WEIGHT = 2;

function centerX(rect: PaneRect): number {
  return (rect.left + rect.right) / 2;
}

function centerY(rect: PaneRect): number {
  return (rect.top + rect.bottom) / 2;
}

/**
 * 在指定方向上选择最近的窗格：先按主方向过滤，再用“主方向距离 + 次方向偏移
 * 加权”排序，避免嵌套布局下选中明显偏斜的窗格。没有目标时返回 undefined。
 */
export function findPaneInDirection(
  current: PaneRect,
  candidates: readonly PaneRect[],
  direction: PaneFocusDirection,
): string | undefined {
  const originX = centerX(current);
  const originY = centerY(current);
  let best: { paneId: string; score: number } | undefined;

  for (const candidate of candidates) {
    if (candidate.paneId === current.paneId) continue;
    const dx = centerX(candidate) - originX;
    const dy = centerY(candidate) - originY;
    let primary: number;
    let transverse: number;
    switch (direction) {
      case 'right':
        if (dx <= EPSILON) continue;
        primary = dx;
        transverse = Math.abs(dy);
        break;
      case 'left':
        if (dx >= -EPSILON) continue;
        primary = -dx;
        transverse = Math.abs(dy);
        break;
      case 'down':
        if (dy <= EPSILON) continue;
        primary = dy;
        transverse = Math.abs(dx);
        break;
      case 'up':
        if (dy >= -EPSILON) continue;
        primary = -dy;
        transverse = Math.abs(dx);
        break;
    }
    const score = primary + transverse * TRANSVERSE_WEIGHT;
    if (best === undefined || score < best.score) {
      best = { paneId: candidate.paneId, score };
    }
  }

  return best?.paneId;
}
