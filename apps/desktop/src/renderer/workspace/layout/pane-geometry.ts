import {
  MAX_PANE_RATIO,
  MIN_PANE_RATIO,
  type LayoutNode,
  type PaneDirection,
} from './pane-tree.js';

const DIVIDER_SIZE = 8;
const LEAF_SIZE = { width: 144, height: 180 };

type PaneSize = Readonly<typeof LEAF_SIZE>;

/** 嵌套子树即使占满 80% 也必须容得下最宽（高）的一侧。 */
function combinedLength(first: number, second: number): number {
  return (
    DIVIDER_SIZE + Math.max(first + second, Math.ceil(Math.max(first, second) / MAX_PANE_RATIO))
  );
}

export function minimumPaneSize(node: LayoutNode): PaneSize {
  if (node.type === 'pane') return LEAF_SIZE;
  const first = minimumPaneSize(node.first);
  const second = minimumPaneSize(node.second);
  return node.direction === 'row'
    ? {
        width: combinedLength(first.width, second.width),
        height: Math.max(first.height, second.height),
      }
    : {
        width: Math.max(first.width, second.width),
        height: combinedLength(first.height, second.height),
      };
}

/** 只在布局实测有尺寸时限制拆分，未完成布局时沿用已有的创建流程。 */
export function canSplitPane(paneId: string, direction: PaneDirection): boolean {
  if (typeof document === 'undefined') return true;
  const pane = [...document.querySelectorAll<HTMLElement>('[data-pane-id]')].find(
    (element) => element.dataset.paneId === paneId,
  );
  if (!pane) return false;
  const { width, height } = pane.getBoundingClientRect();
  if (width === 0 && height === 0) return true;
  return direction === 'row'
    ? width >= combinedLength(LEAF_SIZE.width, LEAF_SIZE.width) && height >= LEAF_SIZE.height
    : height >= combinedLength(LEAF_SIZE.height, LEAF_SIZE.height) && width >= LEAF_SIZE.width;
}

/** 分隔条自身不参与比例分配。窗口小于树下限时，以滚动内容的实际尺寸计算。 */
export function splitRange(node: Extract<LayoutNode, { type: 'split' }>, size: number) {
  const axis = node.direction === 'row' ? 'width' : 'height';
  const first = minimumPaneSize(node.first)[axis];
  const second = minimumPaneSize(node.second)[axis];
  const available = size > 0 ? Math.max(size, combinedLength(first, second)) - DIVIDER_SIZE : 0;
  const min = available > 0 ? Math.max(MIN_PANE_RATIO, first / available) : MIN_PANE_RATIO;
  const max =
    available > 0 ? Math.min(MAX_PANE_RATIO, (available - second) / available) : MAX_PANE_RATIO;
  const clamp = (ratio: number): number => Math.min(max, Math.max(min, ratio));
  return { available, min, max, clamp, ratio: clamp(node.ratio) };
}
