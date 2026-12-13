import { AlertCircle, ChevronDown, ChevronUp, Plus, RotateCw, Search, X } from 'lucide-react';
import type { JSX, RefObject } from 'react';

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
 * 终端面板：空状态、外部执行横幅、会话终态提示、TerminalView 列表与搜索栏。
 * 保留原有 DOM 层级与样式类。
 */
export function TerminalPane({
  activeExecution,
  activeSession,
  api,
  appearance,
  busy,
  focusSignal,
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
  sessions,
  themeState,
  view,
}: {
  activeExecution: McpExecutionEvent | undefined;
  activeSession: SessionSummary | undefined;
  api: DesktopApi;
  appearance: TerminalAppearance;
  busy: boolean;
  focusSignal: number;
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
  sessions: SessionSummary[];
  themeState: ThemeState | undefined;
  view: ViewMode;
}): JSX.Element {
  const activeAvailability =
    activeSession === undefined ? undefined : getSessionAvailability(activeSession);

  return (
    <main className="prototype-workspace relative flex min-w-0 flex-1 overflow-hidden">
      <div
        aria-label="活动终端"
        className="prototype-terminal relative z-10 flex min-w-0 flex-1 flex-col border-r border-border shadow-[inset_-10px_0_20px_rgba(0,0,0,0.2)]"
        id="active-terminal-panel"
        role="tabpanel"
        style={{ backgroundColor: 'var(--terminal-bg)' }}
      >
        {sessions.length === 0 ? (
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
        ) : (
          <>
            <div className="external-execution-slot">
              {activeExecution !== undefined && activeSession !== undefined && (
                <ExternalExecutionStatus
                  execution={activeExecution}
                  onInterrupt={() => void api.terminal.write(activeSession.id, '\x03')}
                />
              )}
              {activeSession !== undefined &&
                !isInteractiveSession(activeSession) &&
                activeAvailability !== undefined && (
                  <aside
                    aria-label="会话终态提示"
                    className={`session-ended-banner is-${activeAvailability.tone}`}
                    data-testid="session-ended-banner"
                  >
                    <div className="session-ended-copy">
                      <AlertCircle aria-hidden="true" size={14} />
                      <span>
                        {activeAvailability.label}（{activeSession.title}
                        ），当前已停止接收输入。
                      </span>
                    </div>
                    <div className="session-ended-actions">
                      <button
                        className="session-ended-button is-primary"
                        disabled={busy}
                        onClick={() => void onRestartSession(activeSession)}
                        type="button"
                      >
                        <RotateCw aria-hidden="true" size={13} />
                        重新启动
                      </button>
                      <button
                        className="session-ended-button"
                        disabled={busy}
                        onClick={() => onCloseSession(activeSession)}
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
              {sessions.map((session) => {
                const isActive = view === 'workspace' && session.id === activeSession?.id;
                return (
                  <div
                    key={session.id}
                    className="absolute inset-0"
                    style={{
                      visibility: session.id === activeSession?.id ? 'visible' : 'hidden',
                    }}
                  >
                    <TerminalView
                      active={isActive}
                      api={api}
                      appearance={appearance}
                      focusSignal={focusSignal}
                      initialEvents={
                        outputHistoryRef.current.get(session.id) ?? EMPTY_OUTPUT_EVENTS
                      }
                      onSearchResults={onSearchResults}
                      searchCommand={isActive ? searchCommand : undefined}
                      searchQuery={isActive && isSearchOpen ? searchQuery : ''}
                      session={session}
                      themeState={themeState ?? DEFAULT_THEME_STATE}
                    />
                  </div>
                );
              })}
              {isSearchOpen && (
                <div className="terminal-search-bar" role="search">
                  <div className="terminal-search-control">
                    <Search aria-hidden="true" size={14} />
                    <input
                      aria-label="搜索终端输出"
                      onChange={(event) => onSearchQueryChange(event.target.value)}
                      onKeyDown={(event) => {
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
          </>
        )}
      </div>
    </main>
  );
}
