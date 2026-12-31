import { ChevronDown, Ellipsis, List, Plus, Settings } from 'lucide-react';
import type { JSX, RefObject } from 'react';

import type { SessionSummary } from '../../preload/preload-api.js';
import synapseTermLogoUrl from '../assets/synapse-term-logo.svg';
import { SessionTabList } from '../sessions/session-tab-list.js';
import type { LayoutNode, PaneDirection } from './layout/pane-tree.js';
import { getShortcutLabel } from './shortcuts.js';
import { SessionStripOverlays } from './workspace-overlays.js';
import type { CloseRangeDirection, ContextMenuState } from './types.js';
import type { WorkspaceExecution } from './use-mcp-workspace.js';

/**
 * 工作区头部：品牌、会话标签、标签工具按钮、设置入口与标签条内浮层。
 * 保留原类名、ARIA 与 `data-testid`，CSS 与 E2E 选择器无需修改。
 */
export function WorkspaceHeader({
  activeSession,
  activeSessionId,
  contextMenu,
  executions,
  hasUpdate,
  isAllSessionsOpen,
  isMac,
  isOverviewOpen,
  layout,
  menuRef,
  onCloseAllFromPopover,
  onCloseAllRequest,
  onCloseCurrentFromContextMenu,
  onCloseRangeFromContextMenu,
  onCloseSession,
  onDismissAllSessions,
  onDismissContextMenu,
  onOpenNewSession,
  onOpenSessionMenu,
  onOpenSettings,
  onOpenOverview,
  onRenameFromContextMenu,
  onRequestRename,
  onSelectSession,
  onSessionQueryChange,
  onShareFromContextMenu,
  onShowSessionAlongside,
  onToggleAllSessions,
  onUnshareSession,
  sessionQuery,
  sessions,
  sharedSessionIds,
  unseenSessionIds,
}: {
  activeSession: SessionSummary | undefined;
  activeSessionId: string;
  contextMenu: ContextMenuState | undefined;
  executions: Map<string, WorkspaceExecution>;
  hasUpdate: boolean;
  isAllSessionsOpen: boolean;
  isMac: boolean;
  isOverviewOpen?: boolean | undefined;
  layout: LayoutNode;
  menuRef: RefObject<HTMLDivElement | null>;
  onCloseAllFromPopover: () => void;
  onCloseAllRequest: () => void;
  onCloseCurrentFromContextMenu: () => void;
  onCloseRangeFromContextMenu: (direction: CloseRangeDirection) => void;
  onCloseSession: (session: SessionSummary) => void;
  onDismissAllSessions: () => void;
  onDismissContextMenu: () => void;
  onOpenNewSession: () => void;
  onOpenSessionMenu: (sessionId: string, x: number, y: number) => void;
  onOpenSettings: () => void;
  onOpenOverview?: (() => void) | undefined;
  onRenameFromContextMenu: () => void;
  onRequestRename: (session: SessionSummary) => void;
  onSelectSession: (sessionId: string, options?: { focusTerminal?: boolean }) => void;
  onSessionQueryChange: (query: string) => void;
  onShareFromContextMenu: () => Promise<void>;
  onShowSessionAlongside: (sessionId: string, direction: PaneDirection) => void;
  onToggleAllSessions: () => void;
  onUnshareSession: (sessionId: string) => Promise<void>;
  sessionQuery: string;
  sessions: SessionSummary[];
  sharedSessionIds: Set<string>;
  unseenSessionIds: ReadonlySet<string>;
}): JSX.Element {
  const allSessionsTitle = `全部会话 (${getShortcutLabel('allSessions', isMac)})`;
  const unseenCount = unseenSessionIds.size;

  return (
    <header className="prototype-header flex h-12 shrink-0 items-center justify-between border-b border-border bg-background px-3">
      <div className="prototype-brand flex shrink-0 items-center gap-2 border-r border-border pr-3">
        <img
          alt="Synapse Term logo"
          className="h-6 w-6"
          height={24}
          src={synapseTermLogoUrl}
          width={24}
        />
        <span className="prototype-brand-name text-[13px] font-semibold text-foreground">
          Synapse Term
        </span>
      </div>

      <div
        className={`session-tab-strip relative z-50 flex min-w-0 flex-1 items-center ${sessions.length === 0 ? 'is-empty' : ''}`}
      >
        <SessionTabList
          activeSessionId={activeSessionId}
          isExecuting={(sessionId) => executions.get(sessionId)?.execution.phase === 'started'}
          isShared={(sessionId) => sharedSessionIds.has(sessionId)}
          onClose={onCloseSession}
          onOpenMenu={onOpenSessionMenu}
          onRename={onRequestRename}
          onSelect={onSelectSession}
          sessions={sessions}
          unseenSessionIds={unseenSessionIds}
        />
        <div className="session-tab-tools flex shrink-0 items-center" role="group">
          <button
            aria-label="新建终端会话"
            className="session-tab-tool"
            onClick={onOpenNewSession}
            title={`新建终端会话 (${getShortcutLabel('newSession', isMac)})`}
            type="button"
          >
            <Plus size={16} />
          </button>
          <button
            aria-expanded={isAllSessionsOpen}
            aria-label="全部会话"
            className="session-tab-tool session-tab-tool-wide relative"
            onClick={onToggleAllSessions}
            title={
              unseenCount ? `${allSessionsTitle}，${unseenCount} 个会话有新输出` : allSessionsTitle
            }
            type="button"
          >
            {unseenCount > 0 && <span aria-hidden="true" className="session-activity-dot" />}
            <List aria-hidden="true" size={15} />
            <span className="session-all-label">全部会话</span>
            {sessions.length > 0 && <span className="session-count">{sessions.length}</span>}
            <ChevronDown aria-hidden="true" size={14} />
          </button>
          <button
            aria-label="当前会话操作"
            aria-haspopup="menu"
            aria-expanded={contextMenu !== undefined}
            className="session-tab-tool"
            disabled={activeSession === undefined}
            onClick={(event) => {
              if (!activeSession) return;
              if (contextMenu) {
                onDismissContextMenu();
                return;
              }
              const rect = event.currentTarget.getBoundingClientRect();
              onOpenSessionMenu(activeSession.id, rect.left, rect.bottom + 6);
            }}
            title="当前会话操作"
            type="button"
          >
            <Ellipsis aria-hidden="true" size={17} />
          </button>
        </div>

        <SessionStripOverlays
          activeSessionId={activeSessionId}
          contextMenu={contextMenu}
          isAllSessionsOpen={isAllSessionsOpen}
          isOverviewOpen={isOverviewOpen}
          layout={layout}
          menuRef={menuRef}
          onCloseAllFromPopover={onCloseAllFromPopover}
          onCloseAllRequest={onCloseAllRequest}
          onCloseCurrentFromContextMenu={onCloseCurrentFromContextMenu}
          onCloseRangeFromContextMenu={onCloseRangeFromContextMenu}
          onCloseSession={onCloseSession}
          onDismissAllSessions={onDismissAllSessions}
          onDismissContextMenu={onDismissContextMenu}
          onOpenOverview={onOpenOverview}
          onRenameFromContextMenu={onRenameFromContextMenu}
          onSelectSession={onSelectSession}
          onSessionQueryChange={onSessionQueryChange}
          onShareFromContextMenu={onShareFromContextMenu}
          onShowSessionAlongside={onShowSessionAlongside}
          onUnshareSession={onUnshareSession}
          sessionQuery={sessionQuery}
          sessions={sessions}
          sharedSessionIds={sharedSessionIds}
          unseenSessionIds={unseenSessionIds}
        />
      </div>

      <div className="prototype-header-divider" />

      <div className="prototype-global-actions relative z-50 flex shrink-0 items-center gap-3">
        <button
          aria-label="设置"
          className="prototype-settings-button relative flex h-8 w-8 items-center justify-center rounded border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          onClick={onOpenSettings}
          title="设置"
          type="button"
        >
          <Settings size={16} />
          {hasUpdate && <span role="img" aria-label="有可用更新" className="update-indicator" />}
        </button>
      </div>
    </header>
  );
}
