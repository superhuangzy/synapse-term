import { AlertTriangle, Check, Copy, Settings, Share2, Terminal, Unlink, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type JSX } from 'react';

import type { McpApprovalMode, McpRuntimeStatus } from '../../shared/contracts.js';
import { cycleDialogFocus } from '../feedback/dialog-navigation.js';
import { PendingButton } from '../feedback/pending-button.js';
import { isImeKey } from '../workspace/ime.js';
import { buildShareText } from './share-text.js';
import { useClipboardFeedback } from './use-clipboard-feedback.js';
import './clipboard-feedback.css';

const APPROVAL_MODE_LABELS: Record<McpApprovalMode, string> = {
  read_only: '只读',
  managed: '托管',
  full: '完全权限',
};

export function ShareDialog({
  active = true,
  mcpStatus,
  onClose,
  onOpenMcpSettings,
  onUnshare,
  readApprovalMode,
  sessionId,
  terminalType,
  title,
}: {
  active?: boolean;
  mcpStatus: McpRuntimeStatus;
  onClose: () => void;
  onOpenMcpSettings?: () => void;
  onUnshare?: () => void | Promise<void>;
  readApprovalMode?: () => Promise<McpApprovalMode>;
  sessionId: string;
  terminalType: string;
  title: string;
}): JSX.Element {
  const shareText = buildShareText({ sessionId, terminalType, title });
  const copyContext = useMemo(
    () => ({}),
    [shareText, mcpStatus.running, mcpStatus.port, mcpStatus.connectionString],
  );
  const shareCopy = useClipboardFeedback(shareText, copyContext);
  const idCopy = useClipboardFeedback(sessionId, copyContext);

  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (active) closeButton.current?.focus();
  }, [active]);

  const [mode, setMode] = useState<McpApprovalMode>();
  useEffect(() => {
    if (!readApprovalMode) return;
    let active = true;
    void readApprovalMode()
      .catch(() => undefined)
      .then((value) => {
        if (active) setMode(value);
      });
    return () => {
      active = false;
    };
  }, [readApprovalMode]);

  return (
    <div
      aria-label="共享终端会话"
      aria-modal="true"
      className="share-dialog-backdrop"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !isImeKey(event.nativeEvent)) {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        } else {
          cycleDialogFocus(event);
        }
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="dialog"
    >
      <section className="share-dialog-card" aria-labelledby="share-dialog-title">
        <header className="share-dialog-header">
          <div className="share-dialog-heading">
            <div className="share-dialog-icon" aria-hidden="true">
              <Share2 size={18} />
            </div>
            <div>
              <p className="mcp-settings-eyebrow">SHARING / MCP</p>
              <h2 id="share-dialog-title">共享 Terminal Session</h2>
            </div>
          </div>
          <button
            aria-label="关闭共享信息窗口"
            ref={closeButton}
            title="关闭窗口并保留共享（Esc）"
            className="share-dialog-close"
            onClick={onClose}
            type="button"
          >
            <X size={16} />
          </button>
        </header>

        <div className="share-dialog-body">
          <div className="share-session-identity">
            <div className="share-session-icon" aria-hidden="true">
              <Terminal size={17} />
            </div>
            <div className="share-session-copy">
              <strong>{title}</strong>
              <span>
                启动 Shell 提示：{terminalType}（仅供参考） <span aria-hidden="true">·</span>{' '}
                <code>{sessionId}</code>
              </span>
            </div>
            <span className="share-session-badge">已共享</span>
          </div>

          <div className={`share-setup-callout ${mcpStatus.running ? '' : 'is-warning'}`}>
            <div className="share-setup-check" aria-hidden="true">
              {mcpStatus.running ? <Check size={15} /> : <AlertTriangle size={15} />}
            </div>
            <div className="share-setup-copy">
              <strong>
                {mcpStatus.running ? '内嵌 MCP Server 可连接' : 'Session 已共享'} · 审批模式：
                {mode ? APPROVAL_MODE_LABELS[mode] : '未知'}
              </strong>
              <p>
                {mcpStatus.running
                  ? '外部客户端可以使用设置页里的服务地址，并在 MCP 服务中配置 Authorization: Bearer <Token> 请求头。'
                  : '内嵌 MCP Server 当前未运行；请先到 MCP 服务设置启用服务并配置 Token。'}{' '}
                下面的 Share Text 不包含真实 Token。
              </p>
              {!mcpStatus.running && onOpenMcpSettings !== undefined && (
                <button className="share-setup-link" onClick={onOpenMcpSettings} type="button">
                  <Settings aria-hidden="true" size={13} />
                  前往 MCP 服务设置
                </button>
              )}
            </div>
          </div>

          <section className="share-setup-callout" aria-label="首次只读核对">
            <div className="share-setup-copy">
              <strong>首次连接，只读核对</strong>
              <p>
                先复制共享提示词块，再按 Esc 关闭窗口并保留共享。共享后，在本地 Shell 输入{' '}
                <code>echo SYNAPSE_OK</code> 并回车。
              </p>
              <p>
                将提示词块交给外部客户端，要求它只调用 <code>synapse_status</code>，再调用{' '}
                <code>synapse_observe</code>，确认输出包含单独一行 <code>SYNAPSE_OK</code>。
              </p>
            </div>
          </section>

          <div className="share-preview">
            <div className="share-preview-heading">
              <div>
                <span className="share-preview-label">Share Text 预览</span>
                <span className="share-preview-hint">可直接粘贴给外部客户端</span>
              </div>
              <span className="share-preview-safe">不含 Token</span>
            </div>
            <pre aria-label="共享提示词预览" tabIndex={0}>
              {shareText}
            </pre>
          </div>
        </div>

        <footer className="share-dialog-actions">
          {shareCopy.error && (
            <p className="clipboard-feedback" role="alert">
              共享提示词块{shareCopy.error}
            </p>
          )}
          {idCopy.error && (
            <p className="clipboard-feedback" role="alert">
              裸 ID {idCopy.error}
            </p>
          )}
          <PendingButton
            busyLabel="复制中…"
            className="share-dialog-button is-primary"
            onClick={shareCopy.copy}
            pending={shareCopy.pending}
            success={false}
          >
            {shareCopy.copied ? <Check size={16} /> : <Share2 size={16} />}
            {shareCopy.copied ? '已复制 Share Text' : '复制共享提示词块'}
          </PendingButton>
          <PendingButton
            busyLabel="复制中…"
            className="share-dialog-button"
            onClick={idCopy.copy}
            pending={idCopy.pending}
            success={false}
          >
            {idCopy.copied ? <Check size={16} /> : <Copy size={16} />}
            {idCopy.copied ? '已复制裸 ID' : '仅复制裸 ID'}
          </PendingButton>
          {onUnshare !== undefined && (
            <PendingButton
              busyLabel="取消共享中…"
              className="share-dialog-button is-danger"
              onClick={onUnshare}
              success={false}
            >
              <Unlink aria-hidden="true" size={15} />
              取消共享
            </PendingButton>
          )}
        </footer>
      </section>
    </div>
  );
}
