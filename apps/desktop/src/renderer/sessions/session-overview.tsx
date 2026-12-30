import { useId, useLayoutEffect, useRef, useState, type JSX, type KeyboardEvent } from 'react';
import { MoreHorizontal, Search, X } from 'lucide-react';

import type { SessionSummary } from '../../preload/preload-api.js';
import { getSessionLabel } from '../session-alias.js';
import { getSessionAvailability } from '../session-status.js';
import { isImeKey } from '../workspace/ime.js';
import { matchesSessionQuery } from './session-query.js';
import { SessionListItemContent } from './session-list-item-content.js';
import './session-overview.css';

type OverviewFilter = 'all' | 'unseen' | 'shared' | 'running' | 'ended';

const filters: { id: OverviewFilter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'unseen', label: '新输出' },
  { id: 'shared', label: '已共享' },
  { id: 'running', label: '运行中' },
  { id: 'ended', label: '已结束' },
];

function matchesFilter(
  session: SessionSummary,
  filter: OverviewFilter,
  sharedSessionIds: ReadonlySet<string>,
  unseenSessionIds: ReadonlySet<string>,
): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'unseen':
      return unseenSessionIds.has(session.id);
    case 'shared':
      return sharedSessionIds.has(session.id);
    case 'running':
      return session.pty === 'running';
    case 'ended':
      return session.pty === 'exited' || session.pty === 'interrupted' || session.pty === 'failed';
  }
}

interface SessionOverviewProps {
  activeSessionId: string | undefined;
  onClose: () => void;
  onOpenMenu: (sessionId: string, x: number, y: number) => void;
  onRequestCloseSelected: (ids: readonly string[], trigger: HTMLButtonElement) => void;
  onSelect: (sessionId: string) => void;
  sessions: SessionSummary[];
  sharedSessionIds: ReadonlySet<string>;
  unseenSessionIds: ReadonlySet<string>;
}

export function SessionOverview({
  activeSessionId,
  onClose,
  onOpenMenu,
  onRequestCloseSelected,
  onSelect,
  sessions,
  sharedSessionIds,
  unseenSessionIds,
}: SessionOverviewProps): JSX.Element {
  const listId = useId();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<OverviewFilter>('all');
  const [selection, setSelection] = useState<readonly string[] | null>(null);
  const selecting = selection !== null;
  const selectedIds = sessions.filter(({ id }) => selection?.includes(id)).map(({ id }) => id);
  if (selecting && selectedIds.length !== selection.length) setSelection(selectedIds);
  const visibleSessions = sessions.filter(
    (session) =>
      matchesFilter(session, filter, sharedSessionIds, unseenSessionIds) &&
      matchesSessionQuery(session, query),
  );
  const hiddenCount =
    selectedIds.length - visibleSessions.filter(({ id }) => selectedIds.includes(id)).length;
  const [highlightedId, setHighlightedId] = useState(
    () =>
      visibleSessions.find((session) => session.id === activeSessionId)?.id ??
      visibleSessions[0]?.id,
  );
  const index = visibleSessions.findIndex((session) => session.id === highlightedId);
  const candidate = visibleSessions[index];
  const highlightedRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    highlightedRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [highlightedId, index, query, filter]);

  function highlightFirst(nextQuery: string, nextFilter: OverviewFilter): void {
    setHighlightedId(
      sessions.find(
        (session) =>
          matchesFilter(session, nextFilter, sharedSessionIds, unseenSessionIds) &&
          matchesSessionQuery(session, nextQuery),
      )?.id,
    );
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (isImeKey(event.nativeEvent)) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat && candidate !== undefined) onSelect(candidate.id);
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const count = visibleSessions.length;
    if (count === 0) return;
    const next =
      event.key === 'ArrowDown'
        ? (index + 1) % count
        : ((index < 0 ? 0 : index) - 1 + count) % count;
    setHighlightedId(visibleSessions[next]?.id);
  }
  return (
    <aside
      aria-label="会话总览"
      className="session-overview"
      data-session-overview="true"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || isImeKey(event.nativeEvent)) return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      <div className="session-overview-header">
        <h2>会话总览</h2>
        <div className="session-overview-actions">
          <button onClick={() => setSelection(selecting ? null : [])} type="button">
            {selecting ? '退出多选' : '多选'}
          </button>
          {selecting && (
            <>
              <button
                disabled={selectedIds.length === 0}
                onClick={() => {
                  setSelection([]);
                  searchRef.current?.focus();
                }}
                type="button"
              >
                清空
              </button>
              <button
                className="session-overview-close-selected"
                disabled={selectedIds.length === 0}
                onClick={(event) => onRequestCloseSelected(selectedIds, event.currentTarget)}
                type="button"
              >
                关闭已选
              </button>
            </>
          )}
        </div>
        <button
          aria-label="关闭会话总览"
          onClick={() => onClose()}
          title="关闭会话总览"
          type="button"
        >
          <X aria-hidden="true" size={15} />
        </button>
      </div>
      <div className="session-all-search">
        <Search aria-hidden="true" size={15} />
        <input
          aria-activedescendant={candidate && listId + '-' + candidate.id}
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded="true"
          aria-label="搜索总览会话"
          autoFocus
          onChange={(event) => {
            setQuery(event.target.value);
            highlightFirst(event.target.value, filter);
          }}
          onKeyDown={handleKeyDown}
          placeholder="搜索会话名称、类型、状态或 ID（至少 4 位）"
          ref={searchRef}
          role="combobox"
          value={query}
        />
      </div>
      <div aria-label="会话筛选" className="session-overview-filters" role="group">
        {filters.map((item) => (
          <button
            aria-pressed={filter === item.id}
            key={item.id}
            onClick={() => {
              setFilter(item.id);
              highlightFirst(query, item.id);
            }}
            type="button"
          >
            {item.label}{' '}
            {
              sessions.filter((session) =>
                matchesFilter(session, item.id, sharedSessionIds, unseenSessionIds),
              ).length
            }
          </button>
        ))}
      </div>
      <div aria-live="polite" className="session-overview-summary" role="status">
        显示 {visibleSessions.length} / {sessions.length} 个会话
        {selecting && ` · 已选 ${selectedIds.length}（筛选隐藏 ${hiddenCount}）`}
      </div>
      <div aria-label="总览会话列表" className="session-all-list" id={listId} role="listbox">
        {visibleSessions.map((session) => {
          const availability = getSessionAvailability(session);
          const { name, suffix } = getSessionLabel(session, sessions);
          const unseen = unseenSessionIds.has(session.id);
          const shared = sharedSessionIds.has(session.id);
          const description = [
            availability.label,
            ...(unseen ? ['有新输出'] : []),
            ...(shared ? ['已共享到 MCP'] : []),
          ].join('，');
          return (
            <div className="session-all-row" key={session.id}>
              {selecting && (
                <label className="session-overview-check">
                  <input
                    aria-label={`勾选 ${session.title} ${session.id}`}
                    checked={selectedIds.includes(session.id)}
                    onChange={(event) => {
                      setSelection(
                        event.currentTarget.checked
                          ? [...selectedIds, session.id]
                          : selectedIds.filter((id) => id !== session.id),
                      );
                    }}
                    type="checkbox"
                  />
                </label>
              )}
              <button
                aria-description={description}
                aria-label={name + ' ' + session.terminalType}
                aria-selected={session.id === activeSessionId}
                className="session-all-select"
                data-highlighted={session.id === highlightedId}
                id={listId + '-' + session.id}
                onClick={() => {
                  setHighlightedId(session.id);
                  onSelect(session.id);
                }}
                ref={session.id === highlightedId ? highlightedRef : undefined}
                role="option"
                type="button"
              >
                <SessionListItemContent
                  availability={availability}
                  session={session}
                  shared={shared}
                  showShareIcon={false}
                  suffix={suffix}
                  unseen={unseen}
                />
              </button>
              <button
                aria-haspopup="menu"
                aria-label={'会话操作 ' + name}
                className="session-all-close session-overview-menu"
                onClick={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  onOpenMenu(session.id, rect.left, rect.bottom + 4);
                }}
                title={'会话操作 ' + name}
                type="button"
              >
                <MoreHorizontal aria-hidden="true" size={15} />
              </button>
            </div>
          );
        })}
        {visibleSessions.length === 0 && (
          <div className="session-all-empty">
            <p>{sessions.length === 0 ? '暂无终端会话' : '没有匹配的会话'}</p>
            <button
              aria-label="重置筛选"
              onClick={() => {
                setQuery('');
                setFilter('all');
                highlightFirst('', 'all');
                searchRef.current?.focus();
              }}
              type="button"
            >
              重置筛选
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
