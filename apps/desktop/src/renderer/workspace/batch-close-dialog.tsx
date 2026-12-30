import type { JSX } from 'react';

import { ConfirmDialog } from '../feedback/index.js';
import { isInteractiveSession } from '../session-selection.js';
import { getSessionAvailability } from '../session-status.js';
import type { BatchConfirmation } from './use-session-workspace.js';
import './batch-close-dialog.css';

function closeAction(
  { scope, targets, includesAll }: BatchConfirmation,
  describeTab: (id: string) => string,
) {
  const count = targets.length;
  if (scope.kind === 'all') {
    const label = includesAll ? '全部' : '清单中的';
    return {
      title: '关闭全部终端会话',
      confirmLabel: '全部关闭',
      question: `确定关闭${label} ${count} 个终端会话吗？`,
    };
  }
  if (scope.kind === 'range') {
    const { sessionId, direction } = scope;
    const side = direction === 'left' ? '左侧' : '右侧';
    return {
      title: `关闭${side}终端会话`,
      confirmLabel: '关闭所选',
      question: `确定关闭清单中的 ${count} 个终端会话吗？这些会话位于${describeTab(sessionId)}${side}。`,
    };
  }
  return {
    title: '关闭已选终端会话',
    confirmLabel: '确认关闭',
    question: `确定关闭已选的 ${count} 个终端会话吗？`,
  };
}

export function BatchCloseDialog({
  describeTab,
  confirmation,
  sharedSessionIds,
  onCancel,
  onConfirm,
}: {
  describeTab: (id: string) => string;
  confirmation: BatchConfirmation;
  sharedSessionIds: ReadonlySet<string>;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}): JSX.Element {
  const { targets, includesAll } = confirmation;
  const { confirmLabel, question, title } = closeAction(confirmation, describeTab);
  const activeCount = targets.filter(isInteractiveSession).length;
  const effect = includesAll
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
      onCancel={onCancel}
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
