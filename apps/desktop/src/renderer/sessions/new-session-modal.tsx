/** 新建终端会话弹窗（自 app.tsx 拆分） */
import { useEffect, useRef, useState, type JSX } from 'react';
import { ChevronDown, X } from 'lucide-react';

import type { SessionEnvironment, SessionSummary } from '../../preload/preload-api.js';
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
      className="new-session-backdrop fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={(event) => {
        if (event.target === event.currentTarget && !creating) onClose();
      }}
    >
      <form
        aria-label="新建终端会话"
        onKeyDown={cycleDialogFocus}
        aria-modal="true"
        className="bg-popover border border-border w-full max-w-md rounded-xl shadow-2xl flex flex-col animate-in zoom-in-95 duration-200"
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
        role="dialog"
      >
        <div className="flex items-center justify-between p-4 border-b border-border/50 bg-background rounded-t-xl">
          <h2 className="text-[15px] font-semibold">新建终端会话</h2>
          <button
            aria-label="关闭新建终端会话"
            disabled={creating}
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
            type="button"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-5 space-y-5">
          <p className="text-[13px] text-muted-foreground leading-relaxed">
            新 Session 会从当前用户主目录启动。在终端中自行完成跳转与认证。
          </p>
          <div className="space-y-2">
            <label
              className="text-[13px] font-medium text-foreground/90"
              htmlFor="prototype-session-name"
            >
              Session Alias
            </label>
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
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm outline-none focus:border-primary transition-colors"
            />
          </div>
          <div className="space-y-2">
            <label
              className="text-[13px] font-medium text-foreground/90"
              htmlFor="prototype-session-shell"
            >
              系统 Shell
            </label>
            <div className="relative">
              <select
                id="prototype-session-shell"
                value={shellKind ?? ''}
                disabled={creating || !canCreate}
                onChange={(event) => setSelectedKind(event.target.value)}
                className="w-full bg-background border border-border rounded-lg pl-3 pr-9 py-2 text-sm outline-none focus:border-primary appearance-none transition-colors cursor-pointer"
              >
                {environment.shells.map((shell) => (
                  <option disabled={!shell.available} key={shell.kind} value={shell.kind}>
                    {shell.label}
                    {shell.available ? '' : '（不可用）'}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                size={15}
              />
            </div>
          </div>
          {detecting && <p role="status">正在检测本机 Shell…</p>}
          {!detecting && !canCreate && (
            <div className="flex items-center justify-between gap-2 text-xs">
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
        <div className="p-4 border-t border-border flex justify-end gap-2 bg-background rounded-b-xl">
          <button
            disabled={creating}
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium border border-border hover:bg-secondary rounded-lg transition-colors"
            type="button"
          >
            取消
          </button>
          <button
            disabled={creating || !canCreate}
            aria-busy={creating || detecting}
            className="px-4 py-2 bg-primary text-primary-foreground text-xs font-semibold rounded-lg hover:bg-primary/90 transition-colors shadow-sm disabled:opacity-40"
            type="submit"
          >
            {creating ? '正在创建…' : detecting ? '正在检测…' : '创建会话'}
          </button>
        </div>
      </form>
    </div>
  );
}
