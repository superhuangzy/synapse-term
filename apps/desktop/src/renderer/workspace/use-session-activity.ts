import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import type { SessionSummary } from '../../preload/preload-api.js';
import type { PaneLeaf } from './layout/pane-tree.js';

/** 只从现有实时输出回调接收 ID，不读取终端历史，也不另建订阅。 */
export function useSessionActivity(
  sessions: readonly SessionSummary[],
  leaves: readonly PaneLeaf[],
): {
  unseenSessionIds: ReadonlySet<string>;
  markSessionOutput: (sessionId: string) => void;
} {
  const waiting = useRef(new Set<string>());
  const [unseenSessionIds, setUnseenSessionIds] = useState<ReadonlySet<string>>(() => new Set());

  useLayoutEffect(() => {
    const hidden = new Set(sessions.map((session) => session.id));
    for (const leaf of leaves) {
      if (leaf.sessionId !== undefined) hidden.delete(leaf.sessionId);
    }
    const retained = new Set<string>();
    for (const id of unseenSessionIds) {
      if (hidden.delete(id)) retained.add(id);
    }
    waiting.current = hidden;
    if (retained.size !== unseenSessionIds.size) setUnseenSessionIds(retained);
  }, [leaves, sessions, unseenSessionIds]);

  const markSessionOutput = useCallback((sessionId: string): void => {
    // 第一个事件同步消费资格，同批抵达的后续输出不再调度渲染。
    if (!waiting.current.delete(sessionId)) return;
    setUnseenSessionIds((current) => new Set(current).add(sessionId));
  }, []);

  return { unseenSessionIds, markSessionOutput };
}
