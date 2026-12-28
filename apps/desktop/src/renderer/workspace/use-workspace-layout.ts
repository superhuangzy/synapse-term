import { useCallback, useRef, useState } from 'react';

import { findPaneInDirection, type PaneFocusDirection } from './layout/pane-focus.js';
import { canSplitPane } from './layout/pane-geometry.js';
import {
  bindSession,
  closePane,
  collectLeaves,
  createPaneLeaf,
  findPane,
  findPaneAfterClose,
  findSessionPane,
  hasBoundSession,
  replaceSessionBinding,
  retainSessionBindings,
  setSplitRatio,
  splitPane,
  type LayoutNode,
  type PaneDirection,
  type PaneLeaf,
  type SplitPath,
} from './layout/pane-tree.js';

export interface WorkspaceLayout {
  /** 当前布局树；只存在于 Renderer 运行期内存。 */
  layout: LayoutNode;
  focusedPaneId: string;
  focusedPane: PaneLeaf | undefined;
  focusedSessionId: string | undefined;
  leaves: PaneLeaf[];
  hasBoundSession: boolean;
  createPaneId: () => string;
  focusPane: (paneId: string) => void;
  focusSessionPane: (sessionId: string) => string | undefined;
  /** 按窗格 DOM 矩形移动焦点；没有目标方向时返回 false。 */
  focusPaneInDirection: (direction: PaneFocusDirection) => boolean;
  bindSessionToPane: (paneId: string, sessionId: string | undefined) => void;
  /** 只清除该 Session 的绑定，窗格保留为空窗格。 */
  unbindSession: (sessionId: string) => void;
  insertSplit: (
    paneId: string,
    direction: PaneDirection,
    newPaneId: string,
    sessionId: string,
  ) => boolean;
  /** 显示已有 Session，不创建或关闭会话。无法新增窗格时保持原布局。 */
  showSessionAlongside: (sessionId: string, direction: PaneDirection) => boolean;
  removePane: (paneId: string) => void;
  changeSplitRatio: (path: SplitPath, ratio: number) => void;
  replaceSessionBinding: (oldSessionId: string, newSessionId: string) => void;
  retainSessions: (validSessionIds: ReadonlySet<string>) => void;
  /** 没有 Session 时收敛回单窗格空状态。 */
  resetIfEmpty: (hasSessions: boolean) => void;
}

/**
 * 工作区布局：布局树、焦点窗格与窗格操作。
 * 所有树操作都是不可变纯函数的包装；焦点移动不修改树。
 */
export function useWorkspaceLayout(): WorkspaceLayout {
  const [layout, setLayout] = useState<LayoutNode>(() => createPaneLeaf('pane-1'));
  const [focusedPaneId, setFocusedPaneId] = useState('pane-1');
  const layoutRef = useRef(layout);
  const focusedRef = useRef(focusedPaneId);
  const paneSequenceRef = useRef(1);
  layoutRef.current = layout;
  focusedRef.current = focusedPaneId;

  const createPaneId = useCallback((): string => {
    paneSequenceRef.current += 1;
    return `pane-${paneSequenceRef.current}`;
  }, []);

  const applyLayout = useCallback((next: LayoutNode, nextFocusedPaneId?: string): void => {
    if (next !== layoutRef.current) {
      layoutRef.current = next;
      setLayout(next);
    }
    if (nextFocusedPaneId !== undefined && nextFocusedPaneId !== focusedRef.current) {
      focusedRef.current = nextFocusedPaneId;
      setFocusedPaneId(nextFocusedPaneId);
    }
  }, []);

  const focusPane = useCallback(
    (paneId: string): void => {
      if (findPane(layoutRef.current, paneId) === undefined) return;
      applyLayout(layoutRef.current, paneId);
    },
    [applyLayout],
  );

  const focusSessionPane = useCallback(
    (sessionId: string): string | undefined => {
      const pane = findSessionPane(layoutRef.current, sessionId);
      if (pane === undefined) return undefined;
      applyLayout(layoutRef.current, pane.paneId);
      return pane.paneId;
    },
    [applyLayout],
  );

  const focusPaneInDirection = useCallback(
    (direction: PaneFocusDirection): boolean => {
      if (typeof document === 'undefined') return false;
      const elements = [...document.querySelectorAll<HTMLElement>('[data-pane-id]')];
      const currentPaneId = focusedRef.current;
      const currentElement = elements.find((element) => element.dataset.paneId === currentPaneId);
      if (currentElement === undefined) return false;
      const currentRect = currentElement.getBoundingClientRect();
      const rects = elements.flatMap((element) => {
        const paneId = element.dataset.paneId;
        if (paneId === undefined) return [];
        const rect = element.getBoundingClientRect();
        return [
          {
            paneId,
            left: rect.left,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
          },
        ];
      });
      const target = findPaneInDirection(
        {
          paneId: currentPaneId,
          left: currentRect.left,
          top: currentRect.top,
          right: currentRect.right,
          bottom: currentRect.bottom,
        },
        rects,
        direction,
      );
      if (target === undefined) return false;
      applyLayout(layoutRef.current, target);
      return true;
    },
    [applyLayout],
  );

  const bindSessionToPane = useCallback(
    (paneId: string, sessionId: string | undefined): void => {
      applyLayout(bindSession(layoutRef.current, paneId, sessionId));
    },
    [applyLayout],
  );

  const unbindSession = useCallback(
    (sessionId: string): void => {
      const pane = findSessionPane(layoutRef.current, sessionId);
      if (pane === undefined) return;
      applyLayout(bindSession(layoutRef.current, pane.paneId, undefined));
    },
    [applyLayout],
  );

  const insertSplit = useCallback(
    (paneId: string, direction: PaneDirection, newPaneId: string, sessionId: string): boolean => {
      const target = findPane(layoutRef.current, paneId);
      if (target === undefined) return false;
      const next = splitPane(
        layoutRef.current,
        paneId,
        direction,
        createPaneLeaf(newPaneId, sessionId),
      );
      applyLayout(next, newPaneId);
      return true;
    },
    [applyLayout],
  );

  const showSessionAlongside = useCallback(
    (sessionId: string, direction: PaneDirection): boolean => {
      if (focusSessionPane(sessionId) !== undefined) return true;
      const target = findPane(layoutRef.current, focusedRef.current);
      if (target === undefined) return false;
      if (target.sessionId === undefined) {
        bindSessionToPane(target.paneId, sessionId);
        return true;
      }
      if (!canSplitPane(target.paneId, direction)) return false;
      return insertSplit(target.paneId, direction, createPaneId(), sessionId);
    },
    [bindSessionToPane, createPaneId, focusSessionPane, insertSplit],
  );

  const removePane = useCallback(
    (paneId: string): void => {
      const next = closePane(layoutRef.current, paneId);
      if (next === undefined) {
        const emptyPaneId = createPaneId();
        applyLayout(createPaneLeaf(emptyPaneId), emptyPaneId);
        return;
      }
      const nextFocus =
        focusedRef.current === paneId
          ? findPaneAfterClose(layoutRef.current, paneId)?.paneId
          : undefined;
      applyLayout(next, nextFocus);
    },
    [applyLayout, createPaneId],
  );

  const changeSplitRatio = useCallback(
    (path: SplitPath, ratio: number): void => {
      applyLayout(setSplitRatio(layoutRef.current, path, ratio));
    },
    [applyLayout],
  );

  const replaceSession = useCallback(
    (oldSessionId: string, newSessionId: string): void => {
      applyLayout(replaceSessionBinding(layoutRef.current, oldSessionId, newSessionId));
    },
    [applyLayout],
  );

  const retainSessions = useCallback(
    (validSessionIds: ReadonlySet<string>): void => {
      applyLayout(retainSessionBindings(layoutRef.current, validSessionIds));
    },
    [applyLayout],
  );

  const resetIfEmpty = useCallback(
    (hasSessions: boolean): void => {
      if (hasSessions) return;
      const leaves = collectLeaves(layoutRef.current);
      if (leaves.length === 1 && leaves[0]?.sessionId === undefined) return;
      const emptyPaneId = createPaneId();
      applyLayout(createPaneLeaf(emptyPaneId), emptyPaneId);
    },
    [applyLayout, createPaneId],
  );

  const focusedPane = findPane(layout, focusedPaneId);
  const leaves = collectLeaves(layout);

  return {
    layout,
    focusedPaneId,
    focusedPane,
    focusedSessionId: focusedPane?.sessionId,
    leaves,
    hasBoundSession: hasBoundSession(layout),
    createPaneId,
    focusPane,
    focusSessionPane,
    focusPaneInDirection,
    bindSessionToPane,
    unbindSession,
    insertSplit,
    showSessionAlongside,
    removePane,
    changeSplitRatio,
    replaceSessionBinding: replaceSession,
    retainSessions,
    resetIfEmpty,
  };
}
