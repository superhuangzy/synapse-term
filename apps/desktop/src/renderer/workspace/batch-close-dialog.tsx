import type { JSX } from 'react';

import type { SessionSummary } from '../../preload/preload-api.js';
import { ConfirmDialog } from '../feedback/index.js';
import { isInteractiveSession } from '../session-selection.js';
import { getSessionAvailability } from '../session-status.js';
import type { SessionWorkspace } from './use-session-workspace.js';
import './batch-close-dialog.css';

function closeAction(
  session: SessionWorkspace,
  describeTab: (id: string) => string,
  count: number,
) {
  if (session.confirmCloseAll) {
    const scope = count === session.sessions.length ? '全部' : '清单中的';
    return {
      title: '关闭全部终端会话',
      confirmLabel: '全部关闭',
      question: `确定关闭${scope} ${count} 个终端会话吗？`,
      onConfirm: session.closeAllSessions,
    };
  }
  if (session.confirmCloseRange) {
    const { sessionId, direction } = session.confirmCloseRange;
    const side = direction === 'left' ? '左侧' : '右侧';
    return {
      title: `关闭${side}终端会话`,
      confirmLabel: '关闭所选',
      question: `确定关闭清单中的 ${count} 个终端会话吗？这些会话位于${describeTab(sessionId)}${side}。`,
      onConfirm: session.closeRangeSessions,
    };
  }
  return {
    title: '关闭已选终端会话',
    confirmLabel: '确认关闭',
    question: `确定关闭已选的 ${count} 个终端会话吗？`,
    onConfirm: session.closeSelectedSessions,
  };
}

export function BatchCloseDialog({
  describeTab,
  session,
  sharedSessionIds,
  targets,
}: {
  describeTab: (id: string) => string;
  session: SessionWorkspace;
  sharedSessionIds: ReadonlySet<string>;
  targets: readonly SessionSummary[];
}): JSX.Element {
  const { confirmLabel, onConfirm, question, title } = closeAction(
    session,
    describeTab,
    targets.length,
  );
  const activeCount = targets.filter(isInteractiveSession).length;
  const effect =
    targets.length === session.sessions.length
      ? '所有 PTY 将被终止，工作区将回到空状态。'
      : '这些会话的 PTY 将被终止，保留窗格布局。';
  return (
    <ConfirmDialog
      confirmDisabled={targets.length === 0}
      confirmLabel={confirmLabel}
      danger
      description={
        targets.length === 0
          ? '没有可关闭的会话。请取消后重新选择。'
          : `${question}其中启动或运行中 ${activeCount} 个。${effect}已关闭会话的共享将失效。`
      }
      onCancel={session.cancelCloseBatch}
      onConfirm={onConfirm}
      open
      title={title}
    >
      {targets.length > 0 && (
        <ol aria-label="待关闭会话" className="batch-close-list" tabIndex={0}>
          {targets.map((session) => (
            <li key={session.id}>
              <strong>{session.title}</strong>
              <code>{session.id}</code>
              {getSessionAvailability(session).label} ·{' '}
              {sharedSessionIds.has(session.id) ? '已共享' : '未共享'}
            </li>
          ))}
        </ol>
      )}
    </ConfirmDialog>
  );
}
