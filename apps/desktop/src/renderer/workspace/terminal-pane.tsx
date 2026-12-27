import { AlertCircle, ChevronDown, ChevronUp, Plus, RotateCw, Search, X } from 'lucide-react';
import { useState, type JSX, type RefObject } from 'react';
import { errorMessageZh } from '../i18n/zh-cn.js';

import type {
  DesktopApi,
  McpExecutionEvent,
  SessionSummary,
  TerminalAppearance,
  TerminalOutputEvent,
  ThemeState,
} from '../../preload/preload-api.js';
import synapseTermLogoUrl from '../assets/synapse-term-logo.svg';
import { ExternalExecutionStatus } from '../mcp/external-execution-status.js';
import { isInteractiveSession } from '../session-selection.js';
import { getSessionAvailability } from '../session-status.js';
import {
  TerminalView,
  type TerminalSearchCommand,
  type TerminalSearchResults,
} from '../terminal/terminal-view.js';
import { isImeKey } from './ime.js';
import type { ViewMode } from './types.js';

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
  focusSignal,
  hasSessions,
  isFocused,
  isSearchOpen,
  onCloseSession,
  onOpenNewSession,
  onRestartSession,
  onSearchClose,
  onSearchQueryChange,
  onSearchResults,
  onSearchStep,
  outputHistoryRef,
  searchCommand,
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
  execution: McpExecutionEvent | undefined;
  fitSignal: number;
  focusSignal: number;
  hasSessions: boolean;
  isFocused: boolean;
  isSearchOpen: boolean;
  onCloseSession: (session: SessionSummary) => void;
  onOpenNewSession: () => void;
  onRestartSession: (session: SessionSummary) => Promise<void>;
  onSearchClose: () => void;
  onSearchQueryChange: (query: string) => void;
  onSearchResults: (results: TerminalSearchResults) => void;
  onSearchStep: (direction: 'next' | 'prev') => void;
  outputHistoryRef: RefObject<Map<string, TerminalOutputEvent[]>>;
  searchCommand: TerminalSearchCommand | undefined;
  searchInputRef: RefObject<HTMLInputElement | null>;
  searchQuery: string;
  searchResults: TerminalSearchResults;
  session: SessionSummary | undefined;
  themeState: ThemeState | undefined;
  view: ViewMode;
}): JSX.Element {
  const [writeError, setWriteError] = useState<{ id: string; message: string }>();
  if (session === undefined) {
    return hasSessions ? (
      <div className="pane-empty-state flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-sm font-medium text-foreground">此窗格未显示 Session</p>
        <p className="text-xs text-muted-foreground">
          从上方标签选择已有 Session，或在当前窗格新建终端；原 Session 会继续运行。
        </p>
        <button
          aria-label="在此窗格新建终端会话"
          className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
          onClick={onOpenNewSession}
          type="button"
        >
          <Plus size={14} />
          新建终端会话
        </button>
      </div>
    ) : (
      <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
        <img
          alt="Synapse Term logo"
          className="h-14 w-14"
          height={56}
          src={synapseTermLogoUrl}
          width={56}
        />
        <div className="space-y-1">
          <p className="text-sm font-medium text-foreground">暂无终端会话</p>
          <p className="text-xs text-muted-foreground">
            新终端将从当前用户主目录启动，在终端中自行完成跳转与认证。
          </p>
        </div>
        <button
          aria-label="快速新建终端会话"
          className="flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
          onClick={onOpenNewSession}
          type="button"
        >
          <Plus size={16} />
          新建终端会话
        </button>
      </div>
    );
  }

  const availability = getSessionAvailability(session);
  const reportWriteError = (error: unknown) =>
    setWriteError({ id: session.id, message: errorMessageZh(error) });

  return (
    <div className="pane-terminal-body flex min-h-0 flex-1 flex-col">
      <div className="external-execution-slot">
        {writeError?.id === session.id && isInteractiveSession(session) && (
          <div role="alert" className="session-ended-banner is-error">
            输入未确认：{writeError.message}
            <button type="button" onClick={() => setWriteError(undefined)}>
              关闭提示
            </button>
          </div>
        )}
        {execution !== undefined && isInteractiveSession(session) && (
          <ExternalExecutionStatus
            execution={execution}
            onInterrupt={() => void api.terminal.write(session.id, '\x03').catch(reportWriteError)}
          />
        )}
        {!isInteractiveSession(session) && availability !== undefined && (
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
                className="session-ended-button is-primary"
                disabled={busy}
                onClick={() => void onRestartSession(session)}
                type="button"
              >
                <RotateCw aria-hidden="true" size={13} />
                重新启动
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
          focusSignal={isFocused ? focusSignal : 0}
          initialEvents={outputHistoryRef.current.get(session.id) ?? EMPTY_OUTPUT_EVENTS}
          onSearchResults={onSearchResults}
          onWriteError={reportWriteError}
          searchCommand={isFocused ? searchCommand : undefined}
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
