import { AlertCircle, ChevronDown, ChevronUp, Plus, RotateCw, Search, X } from 'lucide-react';
import { useState, type JSX, type RefObject } from 'react';
import { errorMessageZh } from '../i18n/zh-cn.js';

import type {
  DesktopApi,
  SessionSummary,
  TerminalAppearance,
  TerminalOutputEvent,
  ThemeState,
} from '../../preload/preload-api.js';
import synapseTermLogoUrl from '../assets/synapse-term-logo.svg';
import { ExternalExecutionStatus } from '../mcp/external-execution-status.js';
import { isInteractiveSession } from '../session-selection.js';
import { getSessionAvailability } from '../session-status.js';
import { TerminalView, type TerminalSearchResults } from '../terminal/terminal-view.js';
import { isImeKey } from './ime.js';
import type { ViewMode } from './types.js';
import type { WorkspaceExecution } from './use-mcp-workspace.js';

const EMPTY_OUTPUT_EVENTS: readonly TerminalOutputEvent[] = [];

const DEFAULT_THEME_STATE: ThemeState = Object.freeze({
  mode: 'system',
  scheme: 'dark',
  customTheme: Object.freeze({
    enabled: false,
    background: '#09090b',
    foreground: '#fafafa',
    accent: '#fafafa',
  }),
});

/**
 * 单个窗格的终端内容：空状态、外部执行横幅、会话终态提示、TerminalView 与搜索栏。
 * 一个窗格最多显示一个 Session；布局与焦点由 SplitPaneLayout 决定。
 */
export function TerminalPane({
  api,
  appearance,
  busy,
  execution,
  fitSignal,
  hasSessions,
  isFocused,
  isRestarting,
  paneLabel,
  isSearchOpen,
  onCloseSession,
  onOpenNewSession,
  onRestartSession,
  onSearchClose,
  onSearchQueryChange,
  onSearchResults,
  onSearchStep,
  outputHistoryRef,
  searchInputRef,
  searchQuery,
  searchResults,
  session,
  themeState,
  view,
}: {
  api: DesktopApi;
  appearance: TerminalAppearance;
  busy: boolean;
  execution: WorkspaceExecution | undefined;
  fitSignal: number;
  hasSessions: boolean;
  isFocused: boolean;
  isRestarting: boolean;
  paneLabel: { name: string; suffix: string } | undefined;
  isSearchOpen: boolean;
  onCloseSession: (session: SessionSummary) => void;
  onOpenNewSession: () => void;
  onRestartSession: (session: SessionSummary) => Promise<void>;
  onSearchClose: () => void;
  onSearchQueryChange: (query: string) => void;
  onSearchResults: (results: TerminalSearchResults) => void;
  onSearchStep: (direction: 'next' | 'prev') => void;
  outputHistoryRef: RefObject<Map<string, TerminalOutputEvent[]>>;
  searchInputRef: RefObject<HTMLInputElement | null>;
  searchQuery: string;
  searchResults: TerminalSearchResults;
  session: SessionSummary | undefined;
  themeState: ThemeState | undefined;
  view: ViewMode;
}): JSX.Element {
  const [writeError, setWriteError] = useState<{ id: string; message: string }>();
  if (session === undefined) {
    return <EmptyPane hasSessions={hasSessions} onOpenNewSession={onOpenNewSession} />;
  }

  const interactive = isInteractiveSession(session);
  const availability = getSessionAvailability(session);
  const reportWriteError = (error: unknown) =>
    setWriteError({ id: session.id, message: errorMessageZh(error) });

  return (
    <div className="pane-terminal-body flex min-h-0 flex-1 flex-col">
      <div className="external-execution-slot">
        {paneLabel && interactive && !execution && writeError?.id !== session.id && (
          <div className="pane-session-label" title={paneLabel.name}>
            <span className="pane-session-title">{session.title}</span>
            {paneLabel.suffix && <span className="pane-session-id">…{paneLabel.suffix}</span>}
            <span className="pane-session-type">{session.terminalType}</span>
          </div>
        )}
        {writeError?.id === session.id && interactive && (
          <div role="alert" className="session-ended-banner is-error">
            输入未确认：{writeError.message}
            <button type="button" onClick={() => setWriteError(undefined)}>
              关闭提示
            </button>
          </div>
        )}
        {execution !== undefined && interactive && (
          <ExternalExecutionStatus
            execution={execution}
            interruptError={execution.interruptError}
            interruptPending={execution.interruptPending}
            onInterrupt={execution.interrupt}
          />
        )}
        {!interactive && availability !== undefined && (
          <aside
            aria-label="会话终态提示"
            className={`session-ended-banner is-${availability.tone}`}
            data-testid="session-ended-banner"
          >
            <div className="session-ended-copy">
              <AlertCircle aria-hidden="true" size={14} />
              <span>
                {availability.label}（{session.title}
                ），当前已停止接收输入。
              </span>
            </div>
            <div className="session-ended-actions">
              <button
                aria-busy={isRestarting}
                className="session-ended-button is-primary"
                disabled={busy}
                onClick={() => void onRestartSession(session)}
                type="button"
              >
                <RotateCw aria-hidden="true" size={13} />
                {isRestarting ? '重启中…' : '重新启动'}
              </button>
              <button
                className="session-ended-button"
                disabled={busy}
                onClick={() => onCloseSession(session)}
                type="button"
              >
                <X aria-hidden="true" size={13} />
                关闭
              </button>
            </div>
          </aside>
        )}
      </div>
      <div className="prototype-terminal-content">
        <TerminalView
          key={session.id}
          active={isFocused && view === 'workspace'}
          api={api}
          appearance={appearance}
          fitSignal={fitSignal}
          initialEvents={outputHistoryRef.current.get(session.id) ?? EMPTY_OUTPUT_EVENTS}
          onSearchResults={onSearchResults}
          onWriteError={reportWriteError}
          searchQuery={isFocused && isSearchOpen ? searchQuery : ''}
          session={session}
          themeState={themeState ?? DEFAULT_THEME_STATE}
        />
        {isFocused && isSearchOpen && (
          <div className="terminal-search-bar" role="search">
            <div className="terminal-search-control">
              <Search aria-hidden="true" size={14} />
              <input
                aria-label="搜索终端输出"
                onChange={(event) => onSearchQueryChange(event.target.value)}
                onKeyDown={(event) => {
                  if (isImeKey(event.nativeEvent)) return;
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    onSearchStep(event.shiftKey ? 'prev' : 'next');
                  } else if (event.key === 'Escape') {
                    event.preventDefault();
                    onSearchClose();
                  }
                }}
                placeholder="搜索终端输出"
                ref={searchInputRef}
                type="text"
                value={searchQuery}
              />
              {searchQuery.length > 0 && (
                <span aria-live="polite" className="terminal-search-count">
                  {searchResults.resultCount > 0
                    ? `${searchResults.resultIndex + 1}/${searchResults.resultCount}`
                    : '0/0'}
                </span>
              )}
              <button
                aria-label="上一匹配项"
                className="terminal-search-action"
                disabled={searchQuery.length === 0}
                onClick={() => onSearchStep('prev')}
                title="上一匹配项 (Shift+Enter)"
                type="button"
              >
                <ChevronUp aria-hidden="true" size={14} />
              </button>
              <button
                aria-label="下一匹配项"
                className="terminal-search-action"
                disabled={searchQuery.length === 0}
                onClick={() => onSearchStep('next')}
                title="下一匹配项 (Enter)"
                type="button"
              >
                <ChevronDown aria-hidden="true" size={14} />
              </button>
              <button
                aria-label="关闭搜索"
                className="terminal-search-action"
                onClick={onSearchClose}
                title="关闭搜索 (Esc)"
                type="button"
              >
                <X aria-hidden="true" size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyPane({
  hasSessions,
  onOpenNewSession,
}: {
  hasSessions: boolean;
  onOpenNewSession: () => void;
}): JSX.Element {
  return (
    <div className="pane-empty-state">
      {!hasSessions && (
        <img alt="Synapse Term logo" height={56} src={synapseTermLogoUrl} width={56} />
      )}
      <p className="pane-empty-title">{hasSessions ? '此窗格未显示 Session' : '暂无终端会话'}</p>
      <p className="pane-empty-hint">
        {hasSessions
          ? '从上方标签选择已有会话，或在此窗格新建终端。'
          : '新终端将从当前用户主目录启动，在终端中自行完成跳转与认证。'}
      </p>
      <button
        aria-label={hasSessions ? '在此窗格新建终端会话' : '快速新建终端会话'}
        className="pane-empty-create"
        onClick={onOpenNewSession}
        type="button"
      >
        <Plus aria-hidden="true" size={16} />
        新建终端会话
      </button>
    </div>
  );
}
