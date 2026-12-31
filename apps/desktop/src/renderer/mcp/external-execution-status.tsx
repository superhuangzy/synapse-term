import { OctagonX, Radio, X } from 'lucide-react';
import type { JSX } from 'react';

import type { McpExecutionEvent } from '../../shared/contracts.js';
import { PendingButton } from '../feedback/pending-button.js';

export function ExternalExecutionStatus({
  execution,
  interruptError,
  interruptPending,
  onDismissInterruptError,
  onInterrupt,
}: {
  execution: McpExecutionEvent;
  interruptError?: string | undefined;
  interruptPending?: boolean;
  onDismissInterruptError?: () => void;
  onInterrupt?: () => void | Promise<void>;
}): JSX.Element | null {
  const source = `来源：${execution.source}`;
  const failure = interruptError === undefined ? undefined : `中断未确认：${interruptError}`;
  const alert = failure !== undefined && (
    <span className="external-execution-error" role="alert" tabIndex={0} title={failure}>
      {failure}
    </span>
  );
  if (execution.phase === 'finished') {
    if (!alert) return null;
    return (
      <div className="interrupt-notice">
        {alert}
        {onDismissInterruptError && (
          <button
            aria-label="关闭中断提示"
            title="关闭中断提示"
            onClick={onDismissInterruptError}
            type="button"
          >
            <X aria-hidden="true" size={14} />
          </button>
        )}
      </div>
    );
  }

  return (
    <aside
      aria-label="外部执行状态"
      className="external-execution-banner"
      data-testid="external-execution-banner"
    >
      <div className="external-execution-status-label" title={source}>
        <Radio aria-hidden="true" size={14} />
        <span>外部执行中</span>
      </div>
      <div className="external-execution-details">
        {alert}
        <code
          aria-label={`外部执行命令：${execution.command}`}
          aria-description={source}
          className="external-execution-command"
          tabIndex={0}
          title={execution.command}
        >
          {execution.command}
        </code>
      </div>
      <span className="external-execution-source" title={source}>
        <span className="external-execution-source-prefix">来源：</span>
        {execution.source}
      </span>
      {onInterrupt !== undefined && (
        <PendingButton
          aria-label="中断外部执行"
          busyLabel="发送中"
          className="external-execution-interrupt"
          onClick={onInterrupt}
          pending={interruptPending ?? false}
          success={false}
          title="向当前 PTY 发送 Ctrl+C 中断"
        >
          <OctagonX aria-hidden="true" size={13} />
          中断
        </PendingButton>
      )}
    </aside>
  );
}
