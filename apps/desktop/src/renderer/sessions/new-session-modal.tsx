/** 新建终端会话弹窗（自 app.tsx 拆分） */
import { useEffect, useRef, useState, type JSX } from 'react';
import { ChevronDown, SquareTerminal } from 'lucide-react';

import type { SessionEnvironment, SessionSummary } from '../../preload/preload-api.js';
import { DialogHeader } from '../feedback/dialog-header.js';
import { cycleDialogFocus } from '../feedback/dialog-navigation.js';
import { errorMessageZh } from '../i18n/zh-cn.js';
import { getDefaultSessionAlias, resolveSessionAlias } from '../session-alias.js';
import { isImeKey } from '../workspace/ime.js';

export function NewSessionModal({
  environment,
  shellDetection,
  retryShellDetection,
  preferredShellKind,
  sessions,
  onClose,
  onCreate,
}: {
  environment: SessionEnvironment;
  shellDetection: 'loading' | 'ready' | 'error';
  retryShellDetection: () => void;
  preferredShellKind: SessionEnvironment['shells'][number]['kind'] | undefined;
  sessions: readonly Pick<SessionSummary, 'title'>[];
  onClose: () => void;
  onCreate: (
    title: string,
    shellKind: SessionEnvironment['shells'][number]['kind'],
  ) => Promise<void>;
}): JSX.Element {
  const availableShells = environment.shells.filter((shell) => shell.available);
  const defaultAlias = getDefaultSessionAlias(sessions);
  const [title, setTitle] = useState(() => defaultAlias);
  const [selectedKind, setSelectedKind] = useState<string>();
  const shellKind = (
    availableShells.find((item) => item.kind === selectedKind) ??
    availableShells.find((item) => item.kind === preferredShellKind) ??
    availableShells[0]
  )?.kind;
  const detecting = shellDetection === 'loading';
  const canCreate =
    shellDetection === 'ready' && Boolean(environment.home) && shellKind !== undefined;
  const composing = useRef(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || composing.current || isImeKey(event)) return;
      if (event.key === 'Escape' && !creating) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [creating, onClose]);

  const create = async (): Promise<void> => {
    if (composing.current || creating || !canCreate) return;
    const alias = resolveSessionAlias(title, sessions);
    setCreating(true);
    setError(undefined);
    try {
      await onCreate(alias, shellKind);
    } catch (caught) {
      setError(errorMessageZh(caught));
      setCreating(false);
    }
  };

  return (
    <div
      className="dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !creating) onClose();
      }}
    >
      <form
        aria-label="新建终端会话"
        onKeyDown={cycleDialogFocus}
        aria-modal="true"
        className="dialog-panel new-session-dialog"
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
        role="dialog"
      >
        <DialogHeader
          closeLabel="关闭新建终端会话"
          disabled={creating}
          icon={SquareTerminal}
          onClose={onClose}
          title="新建终端会话"
        />
        <div className="dialog-body">
          <p className="dialog-note">
            新 Session 会从当前用户主目录启动。在终端中自行完成跳转与认证。
          </p>
          <div className="dialog-field">
            <label htmlFor="prototype-session-name">Session Alias</label>
            <input
              autoFocus
              id="prototype-session-name"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              onCompositionStart={() => {
                composing.current = true;
              }}
              onCompositionEnd={() => {
                composing.current = false;
              }}
              type="text"
              placeholder={defaultAlias}
            />
          </div>
          <div className="dialog-field">
            <label htmlFor="prototype-session-shell">系统 Shell</label>
            <div className="dialog-select">
              <select
                id="prototype-session-shell"
                value={shellKind ?? ''}
                disabled={creating || !canCreate}
                onChange={(event) => setSelectedKind(event.target.value)}
              >
                {environment.shells.map((shell) => (
                  <option disabled={!shell.available} key={shell.kind} value={shell.kind}>
                    {shell.label}
                    {shell.available ? '' : '（不可用）'}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden="true" size={15} />
            </div>
          </div>
          {detecting && <p role="status">正在检测本机 Shell…</p>}
          {!detecting && !canCreate && (
            <div className="shell-detection-error">
              <span role="alert">
                {shellDetection === 'error' ? '检测本机 Shell 失败。' : '未找到可用的本机 Shell。'}
              </span>
              <button type="button" className="mcp-action-button" onClick={retryShellDetection}>
                重新检测
              </button>
            </div>
          )}
          {error !== undefined && (
            <div role="alert" className="settings-error">
              {error}
            </div>
          )}
        </div>
        <div className="dialog-actions">
          <button disabled={creating} onClick={onClose} type="button">
            取消
          </button>
          <button
            disabled={creating || !canCreate}
            aria-busy={creating || detecting}
            className="is-primary"
            type="submit"
          >
            {creating ? '正在创建…' : detecting ? '正在检测…' : '创建会话'}
          </button>
        </div>
      </form>
    </div>
  );
}
