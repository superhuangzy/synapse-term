/**
 * 工作区布局树：窗格是不可变树的叶子，分隔条由 split 节点表达。
 * 这里只处理布局结构，不感知 Session 生命周期或终端实例。
 */
export type PaneDirection = 'row' | 'column';

export type SplitBranch = 'first' | 'second';

/** 从根节点到某个 split 节点的分支序列；根节点自身使用空路径。 */
export type SplitPath = readonly SplitBranch[];

export interface PaneLeaf {
  type: 'pane';
  paneId: string;
  sessionId?: string;
}

export interface PaneSplit {
  type: 'split';
  /** row：左右并排；column：上下堆叠。 */
  direction: PaneDirection;
  /** 第一个子节点的占比，限制在 MIN_PANE_RATIO–MAX_PANE_RATIO。 */
  ratio: number;
  first: LayoutNode;
  second: LayoutNode;
}

export type LayoutNode = PaneLeaf | PaneSplit;

export const MIN_PANE_RATIO = 0.2;
export const MAX_PANE_RATIO = 0.8;
export const DEFAULT_PANE_RATIO = 0.5;

/** 创建未绑定或已绑定 Session 的窗格叶子。 */
export function createPaneLeaf(paneId: string, sessionId?: string): PaneLeaf {
  return sessionId === undefined ? { type: 'pane', paneId } : { type: 'pane', paneId, sessionId };
}

/** 比例统一限制在允许范围内；非法值回退默认比例。 */
export function clampPaneRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) return DEFAULT_PANE_RATIO;
  return Math.min(MAX_PANE_RATIO, Math.max(MIN_PANE_RATIO, ratio));
}

function mapPane(
  layout: LayoutNode,
  paneId: string,
  map: (leaf: PaneLeaf) => LayoutNode,
): LayoutNode {
  if (layout.type === 'pane') {
    if (layout.paneId !== paneId) return layout;
    const next = map(layout);
    return next === layout ? layout : next;
  }
  const first = mapPane(layout.first, paneId, map);
  const second = mapPane(layout.second, paneId, map);
  if (first === layout.first && second === layout.second) return layout;
  return { ...layout, first, second };
}

function clearSession(layout: LayoutNode, sessionId: string): LayoutNode {
  if (layout.type === 'pane') {
    if (layout.sessionId !== sessionId) return layout;
    return createPaneLeaf(layout.paneId);
  }
  const first = clearSession(layout.first, sessionId);
  const second = clearSession(layout.second, sessionId);
  if (first === layout.first && second === layout.second) return layout;
  return { ...layout, first, second };
}

/** 按 paneId 查找窗格叶子。 */
export function findPane(layout: LayoutNode, paneId: string): PaneLeaf | undefined {
  if (layout.type === 'pane') return layout.paneId === paneId ? layout : undefined;
  return findPane(layout.first, paneId) ?? findPane(layout.second, paneId);
}

/** 按 sessionId 查找已绑定窗格；未绑定时返回 undefined。 */
export function findSessionPane(layout: LayoutNode, sessionId: string): PaneLeaf | undefined {
  if (layout.type === 'pane') {
    return layout.sessionId === sessionId ? layout : undefined;
  }
  return findSessionPane(layout.first, sessionId) ?? findSessionPane(layout.second, sessionId);
}

/** 按视觉顺序（前序）收集所有窗格叶子。 */
export function collectLeaves(layout: LayoutNode): PaneLeaf[] {
  if (layout.type === 'pane') return [layout];
  return [...collectLeaves(layout.first), ...collectLeaves(layout.second)];
}

/** 布局中是否已有任何 Session 绑定。 */
export function hasBoundSession(layout: LayoutNode): boolean {
  return collectLeaves(layout).some((leaf) => leaf.sessionId !== undefined);
}

/**
 * 把指定窗格替换为拆分节点。原窗格与原 Session 保持不变；新窗格携带的新
 * Session 会先从其他窗格移除，保证一会话只出现在一个窗格。
 */
export function splitPane(
  layout: LayoutNode,
  paneId: string,
  direction: PaneDirection,
  newPane: PaneLeaf,
  ratio: number = DEFAULT_PANE_RATIO,
): LayoutNode {
  const target = findPane(layout, paneId);
  if (target === undefined) return layout;
  const base =
    newPane.sessionId === undefined || target.sessionId === newPane.sessionId
      ? layout
      : clearSession(layout, newPane.sessionId);
  const split: PaneSplit = {
    type: 'split',
    direction,
    ratio: clampPaneRatio(ratio),
    first: createPaneLeaf(target.paneId, target.sessionId),
    second: newPane,
  };
  return mapPane(base, paneId, () => split);
}

/** 折叠前从同一分割的另一侧按视觉顺序选取接焦窗格。 */
export function findPaneAfterClose(layout: LayoutNode, paneId: string): PaneLeaf | undefined {
  if (layout.type === 'pane') return undefined;
  const { first, second } = layout;
  if (first.type === 'pane' && first.paneId === paneId) return collectLeaves(second)[0];
  if (second.type === 'pane' && second.paneId === paneId) return collectLeaves(first)[0];
  return findPaneAfterClose(first, paneId) ?? findPaneAfterClose(second, paneId);
}

/**
 * 关闭窗格并从树中折叠父节点；关闭最后一个窗格返回 undefined。
 * 找不到目标时返回原树（引用不变）。
 */
export function closePane(layout: LayoutNode, paneId: string): LayoutNode | undefined {
  if (layout.type === 'pane') {
    return layout.paneId === paneId ? undefined : layout;
  }
  const first = closePane(layout.first, paneId);
  const second = closePane(layout.second, paneId);
  if (first === undefined) return second;
  if (second === undefined) return first;
  if (first === layout.first && second === layout.second) return layout;
  return { ...layout, first, second };
}

/**
 * 绑定或清除窗格上的 Session。绑定已有 Session 时会从其他窗格移除它，
 * 保证每个 Session 最多出现在一个窗格。
 */
export function bindSession(
  layout: LayoutNode,
  paneId: string,
  sessionId: string | undefined,
): LayoutNode {
  const target = findPane(layout, paneId);
  if (target === undefined) return layout;
  if (target.sessionId === sessionId) return layout;
  const base = sessionId === undefined ? layout : clearSession(layout, sessionId);
  return mapPane(base, paneId, () => createPaneLeaf(paneId, sessionId));
}

/** 按路径更新某个 split 节点的比例；路径无效或比例未变化时返回原树。 */
export function setSplitRatio(layout: LayoutNode, path: SplitPath, ratio: number): LayoutNode {
  if (layout.type === 'pane') return layout;
  if (path.length === 0) {
    const clamped = clampPaneRatio(ratio);
    if (layout.ratio === clamped) return layout;
    return { ...layout, ratio: clamped };
  }
  const [branch, ...rest] = path;
  if (branch === undefined) return layout;
  const child = layout[branch];
  if (child.type === 'pane') return layout;
  const nextChild = setSplitRatio(child, rest, ratio);
  if (nextChild === child) return layout;
  return { ...layout, [branch]: nextChild };
}

/** 清除已不存在 Session 的绑定；没有变化时返回原树。 */
export function retainSessionBindings(
  layout: LayoutNode,
  validSessionIds: ReadonlySet<string>,
): LayoutNode {
  if (layout.type === 'pane') {
    if (layout.sessionId === undefined || validSessionIds.has(layout.sessionId)) return layout;
    return createPaneLeaf(layout.paneId);
  }
  const first = retainSessionBindings(layout.first, validSessionIds);
  const second = retainSessionBindings(layout.second, validSessionIds);
  if (first === layout.first && second === layout.second) return layout;
  return { ...layout, first, second };
}

/** Session 重启后把窗格绑定从旧 ID 迁移到新 ID。 */
export function replaceSessionBinding(
  layout: LayoutNode,
  oldSessionId: string,
  newSessionId: string,
): LayoutNode {
  const pane = findSessionPane(layout, oldSessionId);
  if (pane === undefined) return layout;
  return bindSession(layout, pane.paneId, newSessionId);
}
