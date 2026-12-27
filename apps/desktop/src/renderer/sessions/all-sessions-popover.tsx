/** 全部会话弹层（自 app.tsx 拆分）：搜索与切换会话 */
import { useId, useLayoutEffect, useRef, useState, type JSX, type KeyboardEvent } from 'react';
import { Search, Share2, SquareX, X } from 'lucide-react';

import type { SessionSummary } from '../../preload/preload-api.js';
import { cycleDialogFocus } from '../feedback/dialog-navigation.js';
import { isInteractiveSession } from '../session-selection.js';
import { getSessionAvailability } from '../session-status.js';
import { isImeKey } from '../workspace/ime.js';
import { UnseenOutputIndicator } from './unseen-output-indicator.js';

const MIN_ID_FRAGMENT_LENGTH = 4;

function searchKey(value: string): string {
  // 同一个 Σ 在查询末尾会转成 ς，在名称中间会转成 σ。
  return value.toLowerCase().replaceAll('ς', 'σ');
}

function filterSessions(sessions: SessionSummary[], query: string): SessionSummary[] {
  const term = searchKey(query.trim());
  if (!term) return sessions;
  return sessions.filter((session) => {
    const id = searchKey(session.id);
    if (id === term || (term.length >= MIN_ID_FRAGMENT_LENGTH && id.includes(term))) return true;
    const status = getSessionAvailability(session).label;
    return [session.title, session.terminalType, session.pty, status].some((value) =>
      searchKey(value).includes(term),
    );
  });
}

function sessionIdSuffix(session: SessionSummary, sessions: SessionSummary[]): string {
  const peers = sessions.filter((item) => item.title === session.title && item.id !== session.id);
  if (peers.length === 0) return '';

  let length = MIN_ID_FRAGMENT_LENGTH;
  while (
    length < session.id.length &&
    peers.some((item) => item.id.endsWith(session.id.slice(-length)))
  ) {
    length += 1;
  }
  return session.id.slice(-length);
}

export function AllSessionsPopover({
  activeSessionId,
  isShared,
  onClose,
  onCloseAll,
  onQueryChange,
  onSelect,
  query,
  sessions,
  unseenSessionIds,
}: {
  activeSessionId: string | undefined;
  isShared?: (sessionId: string) => boolean;
  onClose: (sessionId: string) => void | Promise<void>;
  onCloseAll: () => void;
  onQueryChange: (query: string) => void;
  onSelect: (session: SessionSummary) => void;
  query: string;
  sessions: SessionSummary[];
  unseenSessionIds?: ReadonlySet<string>;
}): JSX.Element {
  const listId = useId();
  const visibleSessions = filterSessions(sessions, query);
  const [highlightedId, setHighlightedId] = useState(
    () => visibleSessions.find((item) => item.id === activeSessionId)?.id ?? visibleSessions[0]?.id,
  );
  // 目标消失时保留空候选，避免 Enter 误选同一位置的另一个 Session。
  const index = visibleSessions.findIndex((session) => session.id === highlightedId);
  const candidate = visibleSessions[index];
  const highlightedRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    highlightedRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [highlightedId, index, query]);

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (isImeKey(event.nativeEvent)) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (candidate !== undefined) onSelect(candidate);
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const count = visibleSessions.length;
    if (count === 0) return;
    const down = event.key === 'ArrowDown';
    const next = down ? (index + 1) % count : ((index < 0 ? 0 : index) - 1 + count) % count;
    setHighlightedId(visibleSessions[next]?.id);
  }

  return (
    <div
      aria-label="全部会话"
      className="session-all-popover"
      role="dialog"
      onKeyDown={cycleDialogFocus}
    >
      <div className="session-all-search">
        <Search size={15} />
        <input
          aria-activedescendant={candidate && `${listId}-${candidate.id}`}
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded="true"
          aria-label="搜索会话"
          autoFocus
          onChange={(event) => {
            const value = event.target.value;
            setHighlightedId(filterSessions(sessions, value)[0]?.id);
            onQueryChange(value);
          }}
          onKeyDown={handleKeyDown}
          placeholder="搜索会话名称、类型、状态或 ID（至少 4 位）"
          role="combobox"
          value={query}
        />
      </div>
      <div aria-label="会话列表" className="session-all-list" id={listId} role="listbox">
        {visibleSessions.map((session) => {
          const availability = getSessionAvailability(session);
          const suffix = sessionIdSuffix(session, sessions);
          const name = suffix ? `${session.title}（ID 后缀 ${suffix}）` : session.title;
          const interactive = isInteractiveSession(session);
          const shared = isShared?.(session.id) === true;
          const unseen = unseenSessionIds?.has(session.id);
          return (
            <div className={`session-all-row ${interactive ? '' : 'is-inactive'}`} key={session.id}>
              <button
                aria-label={`${name} ${session.terminalType}`}
                aria-selected={session.id === activeSessionId}
                aria-description={unseen ? `${availability.label}，有新输出` : availability.label}
                className="session-all-select"
                data-highlighted={session.id === highlightedId}
                id={`${listId}-${session.id}`}
                onClick={() => onSelect(session)}
                ref={session.id === highlightedId ? highlightedRef : undefined}
                role="option"
                type="button"
              >
                <span className="session-all-primary">
                  <span
                    aria-label={availability.label}
                    className={`session-status-dot is-${availability.tone}`}
                    title={availability.label}
                  />
                  <span className="session-all-title">{session.title}</span>
                  <span className="session-all-type">{session.terminalType}</span>
                  {unseen && <UnseenOutputIndicator />}
                  {shared && (
                    <span
                      aria-label="已共享到 MCP"
                      className="session-shared-pill"
                      title="已共享到 MCP"
                    >
                      <Share2 aria-hidden="true" size={11} />
                      已共享
                    </span>
                  )}
                </span>
                <span className="session-all-status">
                  {suffix && <span className="session-all-id">…{suffix}</span>}
                  {availability.label}
                </span>
              </button>
              <button
                aria-label={`关闭 ${name}`}
                className="session-all-close"
                onClick={() => void onClose(session.id)}
                title={`关闭 ${name}`}
                type="button"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
        {visibleSessions.length === 0 && <div className="session-all-empty">没有匹配的会话</div>}
      </div>
      <div className="session-all-footer">
        <button
          aria-label="关闭全部终端"
          className="session-all-close-all flex w-full items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
          disabled={sessions.length === 0}
          onClick={onCloseAll}
          title="关闭全部终端"
          type="button"
        >
          <SquareX size={14} />
          关闭全部终端
        </button>
      </div>
    </div>
  );
}
