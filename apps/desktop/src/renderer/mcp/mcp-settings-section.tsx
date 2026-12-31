import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  EyeOff,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState, type JSX } from 'react';

import type {
  McpApprovalMode,
  McpRuntimeStatus,
  McpSettings,
  SharedMcpSession,
} from '../../shared/contracts.js';
import { PendingButton } from '../feedback/pending-button.js';
import { getSessionLabel } from '../session-alias.js';
import { SettingsSwitch } from '../settings/settings-switch.js';
import { useClipboardFeedback } from './use-clipboard-feedback.js';
import './clipboard-feedback.css';
import './mcp-settings-section.css';

const MODES: Array<{
  label: string;
  value: McpApprovalMode;
  description: string;
  icon: LucideIcon;
}> = [
  {
    value: 'read_only',
    icon: Eye,
    label: '只读',
    description: '仅允许观察类外部调用，不执行命令。',
  },
  {
    value: 'managed',
    icon: ShieldCheck,
    label: '托管',
    description: '低危调用自动通过，高危调用显示审批卡片。',
  },
  {
    value: 'full',
    icon: ShieldAlert,
    label: '完全权限',
    description: '自动放行执行权，但输出仍统一脱敏。',
  },
];

type CopyTarget = 'endpoint' | 'header' | 'token';

export interface McpSettingsViewProps {
  busy: boolean;
  onRegenerateToken: () => void;
  onRevokeToken: () => void;
  onSetMode: (mode: McpApprovalMode) => void;
  onSetPort: (port: number) => void;
  onToggleEnabled: (enabled: boolean) => void;
  onUnshare: (sessionId: string) => Promise<void>;
  shared: SharedMcpSession[];
  showToken: boolean;
  status: McpRuntimeStatus;
  settings: McpSettings;
  onToggleShowToken: () => void;
}

function endpointFor(settings: McpSettings, status: McpRuntimeStatus): string {
  return status.connectionString ?? `http://127.0.0.1:${settings.port}/mcp`;
}

function maskedToken(token: string | undefined): string {
  if (token === undefined) return '未生成 Token';
  return '•'.repeat(Math.max(12, Math.min(28, token.length)));
}

function statusLabel(settings: McpSettings, status: McpRuntimeStatus): string {
  if (status.running) return '运行中';
  return settings.enabled ? '启动中或端口不可用' : '已停用';
}

export function McpSettingsView(props: McpSettingsViewProps): JSX.Element {
  const [portDraft, setPortDraft] = useState(String(props.settings.port));
  const endpoint = endpointFor(props.settings, props.status);
  const token = props.settings.token;
  const authorizationHeader = token === undefined ? '' : `Authorization: Bearer ${token}`;
  const copyContext = useMemo(
    () => ({}),
    [
      props.settings.enabled,
      props.settings.port,
      token,
      props.status.running,
      props.status.port,
      props.status.connectionString,
    ],
  );
  const endpointCopy = useClipboardFeedback(
    props.status.running ? endpoint : undefined,
    copyContext,
  );
  const headerCopy = useClipboardFeedback(
    props.status.running && token !== undefined ? authorizationHeader : undefined,
    copyContext,
  );
  const tokenCopy = useClipboardFeedback(token, copyContext);
  const copies = { endpoint: endpointCopy, header: headerCopy, token: tokenCopy };
  const displayedAuthorization =
    token === undefined
      ? '未生成 Token'
      : `Authorization: Bearer ${props.showToken ? token : maskedToken(token)}`;

  useEffect(() => {
    setPortDraft(String(props.settings.port));
  }, [props.settings.port]);

  const renderCopyButton = (target: CopyTarget, value: string | undefined): JSX.Element => {
    const copy = copies[target];
    const label = {
      endpoint: '复制连接串',
      header: '复制 Authorization 请求头',
      token: '复制 Token',
    }[target];
    const title = target === 'header' ? '复制请求头' : label;
    return (
      <PendingButton
        aria-label={label}
        busyLabel="复制中…"
        className={copy.pending ? 'mcp-action-button is-compact' : 'mcp-icon-button'}
        disabled={!value}
        onClick={copy.copy}
        pending={copy.pending}
        success={false}
        title={copy.pending ? '复制中…' : copy.copied ? '已复制' : title}
      >
        {copy.copied ? <Check size={15} /> : <Copy size={15} />}
      </PendingButton>
    );
  };

  const commitPort = (): void => {
    const port = Number(portDraft);
    if (!Number.isInteger(port) || port < 1 || port > 65_535) {
      setPortDraft(String(props.settings.port));
      return;
    }
    setPortDraft(String(props.settings.port));
    if (port !== props.settings.port) props.onSetPort(port);
  };

  return (
    <div className="mcp-settings-page" data-testid="mcp-service-section">
      <section className="settings-page-heading" aria-labelledby="mcp-settings-title">
        <h2 id="mcp-settings-title">MCP 服务</h2>
      </section>

      <div className="mcp-settings-grid">
        <section className="settings-group" aria-labelledby="mcp-connection-title">
          <div className="mcp-section-heading mcp-service-heading">
            <div>
              <h3 id="mcp-connection-title">内嵌 MCP Server</h3>
              <div
                role="status"
                className={`mcp-runtime-pill ${props.status.running ? 'is-running' : ''}`}
              >
                <span aria-hidden="true" className="mcp-runtime-dot" />
                <span>运行状态：{statusLabel(props.settings, props.status)}</span>
              </div>
            </div>
            <SettingsSwitch
              label="启用本机 MCP 端点"
              checked={props.settings.enabled}
              disabled={props.busy}
              onChange={props.onToggleEnabled}
            />
          </div>

          <div className="mcp-connection-grid">
            <div className="mcp-field">
              <label htmlFor="mcp-endpoint">服务地址</label>
              <div className="mcp-input-action-row">
                <input
                  aria-label="MCP 连接串"
                  className="mcp-readonly-input"
                  id="mcp-endpoint"
                  readOnly
                  value={endpoint}
                />
                {renderCopyButton('endpoint', props.status.running ? endpoint : undefined)}
              </div>
              {endpointCopy.error && (
                <p className="clipboard-feedback" role="alert">
                  服务地址 {endpointCopy.error}
                </p>
              )}
            </div>

            <div className="mcp-field mcp-port-field">
              <label htmlFor="mcp-port">MCP 服务端口</label>
              <div className="mcp-port-input-wrap">
                <input
                  aria-label="MCP 服务端口"
                  aria-describedby="mcp-port-help"
                  className="mcp-number-input"
                  disabled={props.busy}
                  id="mcp-port"
                  inputMode="numeric"
                  max={65_535}
                  min={1}
                  onBlur={commitPort}
                  onChange={(event) => setPortDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      commitPort();
                    }
                  }}
                  type="number"
                  value={portDraft}
                />
                <span aria-hidden="true" className="mcp-port-suffix">
                  TCP
                </span>
              </div>
              <p className="mcp-field-help" id="mcp-port-help">
                修改后重启服务
              </p>
            </div>

            <div className="mcp-field mcp-field-wide">
              <span>Authorization 请求头</span>
              <div className="mcp-input-action-row">
                <code
                  aria-label="Authorization 请求头"
                  className={token === undefined ? 'is-empty' : ''}
                >
                  {displayedAuthorization}
                </code>
                {renderCopyButton('header', props.status.running ? authorizationHeader : undefined)}
              </div>
              {headerCopy.error && (
                <p className="clipboard-feedback" role="alert">
                  Authorization 请求头 {headerCopy.error}
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="settings-group mcp-token-section" aria-labelledby="mcp-token-title">
          <div className="mcp-section-heading">
            <h3 id="mcp-token-title">访问 Token</h3>
            <p>仅向可信的本机外部客户端提供 Token。</p>
          </div>
          <div className="mcp-input-action-row">
            <code className={token === undefined ? 'is-empty' : ''}>
              {props.showToken ? (token ?? '未生成 Token') : maskedToken(token)}
            </code>
            <button
              aria-label={props.showToken ? '隐藏 Token' : '显示 Token'}
              className="mcp-icon-button"
              disabled={token === undefined}
              onClick={props.onToggleShowToken}
              title={props.showToken ? '隐藏 Token' : '显示 Token'}
              type="button"
            >
              {props.showToken ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
            {renderCopyButton('token', token)}
          </div>
          {tokenCopy.error && (
            <p className="clipboard-feedback" role="alert">
              Token {tokenCopy.error}
            </p>
          )}
          <div className="mcp-token-actions">
            <button
              className="mcp-action-button"
              disabled={props.busy}
              onClick={props.onRegenerateToken}
              type="button"
            >
              <RefreshCw size={15} /> 生成新 Token
            </button>
            <button
              className="mcp-action-button is-danger"
              disabled={props.busy || token === undefined}
              onClick={props.onRevokeToken}
              type="button"
            >
              <Trash2 size={15} /> 吊销
            </button>
          </div>
        </section>

        <section className="settings-group mcp-settings-wide" aria-labelledby="mcp-approval-title">
          <div className="mcp-section-heading">
            <h3 id="mcp-approval-title">审批模式</h3>
          </div>
          <div aria-labelledby="mcp-approval-title" className="mcp-mode-options" role="radiogroup">
            {MODES.map((mode) => (
              <label
                className={`mcp-mode-option ${props.settings.approvalMode === mode.value ? 'is-selected' : ''}`}
                key={mode.value}
              >
                <input
                  aria-label={mode.label}
                  checked={props.settings.approvalMode === mode.value}
                  disabled={props.busy}
                  name="approval-mode"
                  onChange={() => props.onSetMode(mode.value)}
                  type="radio"
                  value={mode.value}
                />
                <span className="mcp-mode-copy">
                  <span className="mcp-mode-title">
                    <mode.icon aria-hidden="true" size={16} />
                    {mode.label}
                  </span>
                  <span className="mcp-mode-description">{mode.description}</span>
                </span>
              </label>
            ))}
          </div>
          {props.settings.approvalMode === 'full' && (
            <p className="mcp-warning" role="note">
              <AlertTriangle aria-hidden="true" size={16} />
              <span>
                完全权限会自动执行高风险命令，仅建议在可恢复的隔离环境中使用。输出仍会经过脱敏。
              </span>
            </p>
          )}
        </section>

        <section className="settings-group mcp-settings-wide" aria-labelledby="mcp-shared-title">
          <div className="mcp-section-heading mcp-shared-heading">
            <h3 id="mcp-shared-title">已共享 Session</h3>
            <span className="mcp-count-badge">{props.shared.length}</span>
          </div>
          {props.shared.length === 0 ? (
            <p className="mcp-empty-state">暂无共享 Session</p>
          ) : (
            <ul className="mcp-shared-list">
              {props.shared.map((session) => (
                <li className="mcp-shared-row" key={session.id}>
                  <span className="mcp-shared-status-dot" aria-hidden="true" />
                  <div className="mcp-shared-identity">
                    <strong>{session.title}</strong>
                    <code>{session.id}</code>
                  </div>
                  <time dateTime={session.sharedAt}>
                    {new Date(session.sharedAt).toLocaleString()}
                  </time>
                  <PendingButton
                    aria-label={`取消共享 ${getSessionLabel(session, props.shared).name}`}
                    busyLabel="取消共享中…"
                    className="mcp-action-button is-danger is-compact"
                    disabled={props.busy}
                    onClick={() => props.onUnshare(session.id)}
                    success={false}
                  >
                    取消共享
                  </PendingButton>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
