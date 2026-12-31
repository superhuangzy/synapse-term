import {
  ArrowDownToLine,
  ChevronRight,
  Download,
  ExternalLink,
  RefreshCw,
  RotateCw,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type JSX } from 'react';

import {
  RELEASES_URL,
  type InstallationImpact,
  type UpdateApi,
  type UpdateState,
} from '../../shared/update-contracts.js';
import { ConfirmDialog } from '../feedback/confirm-dialog.js';
import { SettingsSwitch } from './settings-switch.js';
import { useUpdateState } from './use-update-state.js';
import './update-settings.css';

function statusText(state: UpdateState): string {
  switch (state.phase) {
    case 'idle':
      return state.lastCheckedAt ? '已是最新版本' : '尚未检查更新';
    case 'checking':
      return '正在检查更新';
    case 'available':
      return `新版本 ${state.candidate?.version ?? ''} 可用`;
    case 'downloading':
      return state.progress === null ? '正在下载更新' : `正在下载 ${Math.floor(state.progress)}%`;
    case 'verifying':
      return '正在校验更新包';
    case 'ready':
      return '更新包已校验，可以安装';
    case 'installing':
      return '正在安装，请完成系统授权';
    case 'error':
      return state.error?.message ?? '更新失败';
    case 'unsupported':
      return state.unsupportedReason ?? '当前环境不支持应用内更新';
  }
}

function useCheckCooldown(nextCheckAt: number | null): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    let timer: number | undefined;
    const refresh = (): void => {
      const remaining = Math.max(0, (nextCheckAt ?? 0) - Date.now());
      setSeconds(Math.ceil(remaining / 1000));
      // 按截止时间对齐下一秒，重新进入设置或计时器延迟都不会延长等待。
      if (remaining > 0) timer = window.setTimeout(refresh, remaining % 1000 || 1000);
    };
    refresh();
    return () => window.clearTimeout(timer);
  }, [nextCheckAt]);
  return seconds;
}

function getUpdateActions(state: UpdateState | null | undefined) {
  if (!state) return {};
  const { phase, error, candidate, nextCheckAt } = state;
  const canCancel = phase === 'downloading' || phase === 'verifying';
  const canCheck =
    !canCancel &&
    !['checking', 'installing', 'unsupported', 'ready'].includes(phase) &&
    error?.stage !== 'install';
  const canDownload =
    phase === 'available' ||
    (phase === 'error' && ['download', 'verify', 'prepare'].includes(error?.stage ?? ''));
  return {
    check: canCheck
      ? { nextCheckAt, label: error?.stage === 'check' ? '重试检查' : '检查更新' }
      : null,
    download:
      canDownload && candidate
        ? { id: candidate.id, label: phase === 'error' ? '重新下载' : '下载更新' }
        : null,
    canCancel,
    installCandidate: phase === 'ready' || error?.stage === 'prepare' ? candidate : null,
  };
}

export function UpdateSettings({
  api,
  isMac = false,
}: {
  api: UpdateApi;
  isMac?: boolean;
}): JSX.Element {
  const { state, error, setError, retry } = useUpdateState(api);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [impact, setImpact] = useState<InstallationImpact | null>(null);
  const run = async (action: () => Promise<unknown>): Promise<void> => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (error) {
      setError(error instanceof Error ? error.message : '更新操作失败，请重试');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  const { check, download, canCancel, installCandidate } = getUpdateActions(state);
  const cooldown = useCheckCooldown(check?.nextCheckAt ?? null);
  return (
    <section aria-labelledby="application-update-title" className="settings-group update-settings">
      <div className="settings-group-heading">
        <h2 id="application-update-title">
          <ArrowDownToLine aria-hidden="true" size={18} />
          软件更新
        </h2>
        {state && (
          <SettingsSwitch
            label="自动检查更新"
            checked={state.automaticChecks}
            disabled={busy || state.phase === 'unsupported' || state.phase === 'installing'}
            onChange={(checked) => void run(() => api.setAutomaticChecks(checked))}
          />
        )}
      </div>
      <div className="update-summary">
        <div className="update-version">
          <span>Synapse Term{state ? ` ${state.currentVersion}` : ''}</span>
          <p
            role="status"
            aria-live="polite"
            className="update-status"
            data-phase={state === undefined ? 'error' : state?.phase}
            id="update-state-status"
            tabIndex={state === undefined ? 0 : undefined}
          >
            {state ? statusText(state) : (error ?? '正在读取更新状态')}
          </p>
          {error && state && (
            <p role="alert" className="update-error">
              {error}
            </p>
          )}
          {state?.lastCheckedAt && (
            <p className="update-checked-at">
              上次检查：
              <time dateTime={state.lastCheckedAt}>
                {new Date(state.lastCheckedAt).toLocaleString()}
              </time>
            </p>
          )}
          {canCancel && (
            <progress aria-label="更新下载进度" max={100} value={state?.progress ?? undefined} />
          )}
          {check && cooldown > 0 && (
            <p className="update-checked-at" id="update-check-cooldown" role="timer">
              {cooldown} 秒后可再次检查
            </p>
          )}
        </div>
        <div className="update-actions">
          {!state && (
            <button
              type="button"
              className="mcp-action-button"
              aria-busy={state === null}
              aria-describedby="update-state-status"
              disabled={state === null}
              onClick={() => void retry()}
            >
              <RefreshCw size={15} aria-hidden="true" />
              {state === null ? '正在读取更新状态…' : '重试读取更新状态'}
            </button>
          )}
          {check && (
            <button
              type="button"
              className="mcp-action-button"
              aria-describedby={cooldown > 0 ? 'update-check-cooldown' : undefined}
              disabled={busy || cooldown > 0}
              onClick={() => void run(() => api.check())}
            >
              <RefreshCw size={15} aria-hidden="true" />
              {check.label}
            </button>
          )}
          {download && (
            <button
              type="button"
              className="mcp-action-button is-primary"
              disabled={busy}
              onClick={() => void run(() => api.download(download.id))}
            >
              <Download size={15} aria-hidden="true" />
              {download.label}
            </button>
          )}
          {canCancel && (
            <button
              type="button"
              className="mcp-action-button"
              onClick={() => void api.cancel().catch(() => setError('取消下载失败'))}
            >
              <X size={15} aria-hidden="true" />
              取消下载
            </button>
          )}
          {installCandidate && (
            <button
              type="button"
              className="mcp-action-button is-primary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  setImpact(await api.getInstallImpact(installCandidate.id));
                })
              }
            >
              <RotateCw size={15} aria-hidden="true" />
              重启并更新
            </button>
          )}
        </div>
      </div>
      <div className="update-releases">
        <a className="update-release-link" href={RELEASES_URL} target="_blank" rel="noreferrer">
          <ExternalLink size={14} aria-hidden="true" />
          GitHub Releases
        </a>
        {state?.candidate?.releaseNotes && (
          <details className="update-release-notes">
            <summary>
              <ChevronRight aria-hidden="true" className="update-release-chevron" size={15} />
              <span>{state.candidate.version} 发布说明</span>
            </summary>
            <pre>{state.candidate.releaseNotes}</pre>
          </details>
        )}
      </div>
      {isMac && (
        <p className="update-checked-at">
          当前发行版没有 Apple Developer ID 签名和公证，安装可能需要系统授权。
        </p>
      )}
      <ConfirmDialog
        open={impact !== null}
        title={`安装 Synapse Term ${impact?.version ?? ''}`}
        description={`更新将结束当前 ${impact?.sessionCount ?? 0} 个 Session，并重新启动应用。已结束的 Session 无法恢复。${isMac ? '安装阶段仍需联网下载，并可能需要系统授权。' : ''}`}
        confirmLabel="结束 Session 并更新"
        onCancel={() => setImpact(null)}
        pending={busy}
        onConfirm={async () => {
          if (!impact) return;
          const confirmed = impact;
          setImpact(null);
          await run(() => api.install(confirmed.candidateId, confirmed.confirmationId));
        }}
      />
    </section>
  );
}
