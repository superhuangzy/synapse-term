import { Clock, ShieldAlert } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type JSX } from 'react';

import type { McpApprovalDecision, McpApprovalRequest } from '../../shared/contracts.js';
import { cycleDialogFocus } from '../feedback/dialog-navigation.js';
import { errorMessageZh, riskReasonZh } from '../i18n/zh-cn.js';

const RISK_LABELS = {
  read_only: '只读',
  unknown: '未分类',
  mutating: '低危写',
  privileged: '特权',
  destructive: '破坏性',
} as const;

function formatBytes(value: number): string {
  return `${value.toLocaleString('en-US')} bytes`;
}

function remainingSecondsOf(expiresAt: number | undefined): number | undefined {
  if (expiresAt === undefined) return undefined;
  return Math.max(0, Math.ceil((expiresAt - Date.now()) / 1_000));
}

export function ApprovalCard({
  active = true,
  request,
  sessionTitle,
  onDecide,
}: {
  active?: boolean;
  request: McpApprovalRequest;
  sessionTitle?: string | undefined;
  onDecide: (decision: McpApprovalDecision) => void | Promise<void>;
}): JSX.Element | null {
  const cardRef = useRef<HTMLElement>(null);
  const commandRef = useRef<HTMLPreElement>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | undefined>(() =>
    remainingSecondsOf(request.expiresAt),
  );
  const [commandOverflow, setCommandOverflow] = useState(false);
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  async function decide(decision: McpApprovalDecision) {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError(undefined);
    cardRef.current?.focus({ preventScroll: true });
    try {
      await onDecide(decision);
    } catch (caught) {
      setError(errorMessageZh(caught));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  useLayoutEffect(() => {
    const card = cardRef.current;
    const previous = document.activeElement;
    card?.focus({ preventScroll: true });
    return () => {
      // 仅归还卡片仍持有的焦点，保留用户在等待期间主动移焦的选择。
      if (
        card?.contains(document.activeElement) &&
        previous instanceof HTMLElement &&
        previous.isConnected
      ) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [active, request.id]);

  useEffect(() => {
    const pre = commandRef.current;
    if (pre === null) return;
    setCommandOverflow(
      pre.scrollHeight > pre.clientHeight + 1 || pre.scrollWidth > pre.clientWidth + 1,
    );
  }, [active, request.command, request.id]);

  useEffect(() => {
    setRemainingSeconds(remainingSecondsOf(request.expiresAt));
    if (request.expiresAt === undefined) return undefined;
    const timer = window.setInterval(() => {
      setRemainingSeconds(remainingSecondsOf(request.expiresAt));
    }, 500);
    return () => window.clearInterval(timer);
  }, [request.expiresAt, request.id]);

  // 遮挡期间保留同一请求的提交状态和截止时间。
  if (!active) return null;
  const pendingCount = request.pendingCount ?? 0;

  return (
    <div aria-label="MCP 审批" aria-modal="true" className="approval-backdrop" role="dialog">
      <section
        aria-labelledby="approval-title"
        className="approval-card"
        onKeyDown={cycleDialogFocus}
        ref={cardRef}
        tabIndex={-1}
      >
        <div className="approval-header">
          <div className="approval-header-icon">
            <ShieldAlert aria-hidden="true" size={20} />
          </div>
          <div className="approval-header-copy">
            <p className="approval-eyebrow">审批卡片 / MANUAL DECISION</p>
            <h2 id="approval-title">需要人工裁决</h2>
            <p className="approval-header-note">外部客户端请求执行一条需要你确认的命令。</p>
          </div>
          <div className="approval-header-meta">
            {remainingSeconds !== undefined && (
              <span
                aria-label={`剩余 ${remainingSeconds} 秒自动拒绝`}
                className={`approval-countdown ${remainingSeconds <= 15 ? 'is-urgent' : ''}`}
              >
                <Clock aria-hidden="true" size={12} />
                {remainingSeconds}s
              </span>
            )}
            {pendingCount > 0 && (
              <span className="approval-queue-badge">另有 {pendingCount} 条待审批</span>
            )}
          </div>
        </div>
        <div className="approval-content">
          <dl className="approval-details">
            <div className="approval-detail">
              <dt>目标 Session</dt>
              <dd className="approval-session-target">
                {sessionTitle !== undefined && sessionTitle.length > 0 && (
                  <strong className="approval-session-alias">{sessionTitle}</strong>
                )}
                <code>{request.sessionId}</code>
              </dd>
            </div>
            <div className="approval-detail">
              <dt>风险分类</dt>
              <dd>
                <span className={`risk-badge is-${request.risk}`}>{RISK_LABELS[request.risk]}</span>
              </dd>
            </div>
          </dl>

          {request.kind === 'interactive' && request.inputGrantMode !== undefined && (
            <section className="approval-section" aria-labelledby="approval-input-title">
              <div className="approval-section-heading">
                <div>
                  <h3 id="approval-input-title">后续输入授权</h3>
                  <p>本次启动只授予固定范围的输入能力，不包含未来输入内容。</p>
                </div>
              </div>
              <dl className="approval-details" data-approval-input-grant="true">
                <div className="approval-detail">
                  <dt>授权档位</dt>
                  <dd>
                    <code>{request.inputGrantMode}</code>
                  </dd>
                </div>
                {request.inputLimits !== undefined && (
                  <>
                    <div className="approval-detail">
                      <dt>固定调用上限</dt>
                      <dd>{request.inputLimits.maxCalls.toLocaleString('en-US')} 次</dd>
                    </div>
                    <div className="approval-detail">
                      <dt>固定字节上限</dt>
                      <dd>{formatBytes(request.inputLimits.maxBytes)}</dd>
                    </div>
                    <div className="approval-detail">
                      <dt>连续空闲上限</dt>
                      <dd>{Math.round(request.inputLimits.idleTimeoutMs / 60_000)} 分钟</dd>
                    </div>
                  </>
                )}
              </dl>
            </section>
          )}

          {request.kind === 'free_input' && (
            <section className="approval-section" aria-labelledby="approval-free-input-title">
              <div className="approval-section-heading">
                <div>
                  <h3 id="approval-free-input-title">待发送的自由输入</h3>
                  <p>审批匹配使用规范化文本和按序键名。</p>
                </div>
              </div>
              {request.text !== undefined && request.text.length > 0 && (
                <pre className="approval-command-scroll" tabIndex={0} title={request.text}>
                  {request.text}
                </pre>
              )}
              {request.keys !== undefined && request.keys.length > 0 && (
                <p className="approval-reason">键名：{request.keys.join('、')}</p>
              )}
            </section>
          )}

          <section className="approval-section" aria-labelledby="approval-command-title">
            <div className="approval-section-heading">
              <div>
                <h3 id="approval-command-title">命令全文</h3>
                <p>请确认命令目标和参数后再选择裁决。</p>
              </div>
              {commandOverflow && <span className="approval-section-hint">可滚动查看</span>}
            </div>
            <pre
              aria-label="命令全文"
              className="approval-command-scroll"
              ref={commandRef}
              tabIndex={commandOverflow ? 0 : -1}
              title={request.command}
            >
              {request.command}
            </pre>
          </section>

          <section className="approval-section approval-reason-section">
            <h3>风险理由</h3>
            <p className="approval-reason">
              {request.reasons.map(riskReasonZh).join('；') || '策略引擎未提供理由'}
            </p>
          </section>
        </div>
        {error && <p role="alert">审批提交失败：{error}</p>}
        <div className="approval-actions" aria-busy={pending}>
          <button
            className="primary"
            data-decision="allow_once"
            disabled={pending}
            onClick={() => void decide('allow_once')}
            type="button"
          >
            允许一次
          </button>
          <button
            data-decision="allow_session"
            disabled={pending}
            onClick={() => void decide('allow_session')}
            type="button"
          >
            本会话内放行该命令
          </button>
          <button
            className="danger"
            data-decision="denied"
            disabled={pending}
            onClick={() => void decide('denied')}
            type="button"
          >
            拒绝
          </button>
        </div>
      </section>
    </div>
  );
}
