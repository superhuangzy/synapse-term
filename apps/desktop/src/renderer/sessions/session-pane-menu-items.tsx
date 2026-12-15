import { Columns2, Focus, Rows2 } from 'lucide-react';
import type { JSX } from 'react';

import {
  findSessionPane,
  type LayoutNode,
  type PaneDirection,
} from '../workspace/layout/pane-tree.js';

export function SessionPaneMenuItems({
  activeSessionId,
  layout,
  onShowSessionAlongside,
  sessionId,
}: {
  activeSessionId: string;
  layout: LayoutNode;
  onShowSessionAlongside: (sessionId: string, direction: PaneDirection) => void;
  sessionId: string;
}): JSX.Element {
  const visible = findSessionPane(layout, sessionId) !== undefined;
  const show = (direction: PaneDirection): void => onShowSessionAlongside(sessionId, direction);

  if (visible || !activeSessionId) {
    return (
      <button onClick={() => show('row')} role="menuitem" type="button">
        <Focus aria-hidden="true" size={14} />
        {visible ? '聚焦所在窗格' : '在空窗格中显示'}
      </button>
    );
  }

  return (
    <>
      <button onClick={() => show('row')} role="menuitem" type="button">
        <Columns2 aria-hidden="true" size={14} /> 向右并排显示
      </button>
      <button onClick={() => show('column')} role="menuitem" type="button">
        <Rows2 aria-hidden="true" size={14} /> 向下并排显示
      </button>
    </>
  );
}
