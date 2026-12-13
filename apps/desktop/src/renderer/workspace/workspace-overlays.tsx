import { Pencil, Share2, Unlink, X } from 'lucide-react';
import type { JSX, RefObject } from 'react';

import type {
  DesktopApi,
  GeneralSettings,
  SharedMcpSession,
  SessionSummary,
} from '../../preload/preload-api.js';
import { ConfirmDialog } from '../feedback/index.js';
import { ApprovalCard } from '../mcp/approval-card.js';
import { ShareDialog } from '../mcp/share-dialog.js';
import { AllSessionsPopover, NewSessionModal } from '../sessions/index.js';
import { SettingsWorkspace, type SettingsCategoryId } from '../settings/settings-workspace.js';
import type { McpWorkspace } from './use-mcp-workspace.js';
import type { SessionWorkspace } from './use-session-workspace.js';
import type { CloseRangeDirection, ContextMenuState, ViewMode } from './types.js';

/**
 * 会话标签条内的浮层：上下文菜单与全部会话弹层。
 * 保留原有 DOM 位置（位于 `.session-tab-strip` 内）与键盘导航行为。
 */
export function SessionStripOverlays({
  activeSessionId,
  contextMenu,
  isAllSessionsOpen,
  menuRef,
  onCloseAllFromPopover,
  onCloseAllRequest,
  onCloseCurrentFromContextMenu,
  onCloseRangeFromContextMenu,
  onCloseSession,
  onDismissAllSessions,
  onDismissContextMenu,
  onRenameFromContextMenu,
  onSelectSession,
  onSessionQueryChange,
  onShareFromContextMenu,
  onUnshareSession,
  sessionQuery,
  sessions,
  sharedSessionIds,
}: {
  activeSessionId: string;
  contextMenu: ContextMenuState | undefined;
  isAllSessionsOpen: boolean;
  menuRef: RefObject<HTMLDivElement | null>;
  onCloseAllFromPopover: () => void;
  onCloseAllRequest: () => void;
  onCloseCurrentFromContextMenu: () => void;
  onCloseRangeFromContextMenu: (direction: CloseRangeDirection) => void;
  onCloseSession: (session: SessionSummary) => void;
  onDismissAllSessions: () => void;
  onDismissContextMenu: () => void;
  onRenameFromContextMenu: () => void;
  onSelectSession: (sessionId: string, options?: { focusTerminal?: boolean }) => void;
  onSessionQueryChange: (query: string) => void;
  onShareFromContextMenu: () => Promise<void>;
  onUnshareSession: (sessionId: string) => Promise<void>;
  sessionQuery: string;
  sessions: SessionSummary[];
  sharedSessionIds: Set<string>;
}): JSX.Element {
  const contextMenuIndex =
    contextMenu === undefined
      ? -1
      : sessions.findIndex((session) => session.id === contextMenu.sessionId);
  const contextMenuCanCloseLeft = contextMenuIndex > 0;
  const contextMenuCanCloseRight = contextMenuIndex >= 0 && contextMenuIndex < sessions.length - 1;
  const contextMenuIsShared =
    contextMenu !== undefined && sharedSessionIds.has(contextMenu.sessionId);

  return (
    <>
      {contextMenu !== undefined && (
        <div
          aria-label="会话操作菜单"
          className="session-context-menu"
          ref={menuRef}
          role="menu"
          onKeyDown={(event) => {
            const items = [
              ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
                '[role="menuitem"]:not(:disabled)',
              ),
            ];
            const index = items.findIndex((item) => item === document.activeElement);
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              items[
                (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
              ]?.focus();
            }
          }}
          style={{ left: contextMenu.x, top: contextMenu.y }}
        >
          <button onClick={onRenameFromContextMenu} role="menuitem" type="button">
            <Pencil size={14} /> 重命名
          </button>
          <button onClick={() => void onShareFromContextMenu()} role="menuitem" type="button">
            <Share2 size={14} /> {contextMenuIsShared ? '查看共享信息' : '共享到 MCP'}
          </button>
          {contextMenuIsShared && (
            <button
              onClick={() => {
                onDismissContextMenu();
                void onUnshareSession(contextMenu.sessionId);
              }}
              role="menuitem"
              type="button"
            >
              <Unlink size={14} /> 取消共享
            </button>
          )}
          <div className="session-menu-separator" />
          <button onClick={onCloseCurrentFromContextMenu} role="menuitem" type="button">
            关闭当前
          </button>
          <button
            disabled={!contextMenuCanCloseLeft}
            onClick={() => onCloseRangeFromContextMenu('left')}
            role="menuitem"
            type="button"
          >
            关闭左侧所有
          </button>
          <button
            disabled={!contextMenuCanCloseRight}
            onClick={() => onCloseRangeFromContextMenu('right')}
            role="menuitem"
            type="button"
          >
            关闭右侧所有
          </button>
          <button onClick={onCloseAllRequest} role="menuitem" type="button">
            关闭所有
          </button>
        </div>
      )}

      {isAllSessionsOpen && (
        <AllSessionsPopover
          activeSessionId={activeSessionId}
          isShared={(sessionId) => sharedSessionIds.has(sessionId)}
          onClose={(sessionId) => {
            const session = sessions.find((candidate) => candidate.id === sessionId);
            if (session !== undefined) {
              onDismissAllSessions();
              onCloseSession(session);
            }
          }}
          onCloseAll={onCloseAllFromPopover}
          onQueryChange={onSessionQueryChange}
          onSelect={(session) => {
            onSelectSession(session.id);
            onDismissAllSessions();
          }}
          query={sessionQuery}
          sessions={sessions}
        />
      )}
    </>
  );
}

/** 工作区内的点击穿透遮罩：原实现位于 `<main>` 之后。 */
export function WorkspaceDismissBackdrop({
  visible,
  onDismiss,
}: {
  visible: boolean;
  onDismiss: () => void;
}): JSX.Element | null {
  if (!visible) return null;
  return <div className="fixed inset-0 z-40" onClick={onDismiss} />;
}

/**
 * 根级浮层：设置工作区、新建/重命名/关闭确认、Sharing、审批卡片与错误提示。
 */
export function WorkspaceOverlays({
  api,
  hasUpdate,
  mcp,
  onBack,
  onCloseShareDialog,
  onGeneralSettingsChanged,
  onOpenMcpSettings,
  onSelectCategory,
  onSharedChanged,
  session,
  settingsCategory,
  themeScheme,
  view,
}: {
  api: DesktopApi;
  hasUpdate: boolean;
  mcp: McpWorkspace;
  onBack: () => void;
  onCloseShareDialog: () => void;
  onGeneralSettingsChanged: (settings: GeneralSettings) => void;
  onOpenMcpSettings: () => void;
  onSelectCategory: (category: SettingsCategoryId) => void;
  onSharedChanged: (shared: readonly SharedMcpSession[]) => void;
  session: SessionWorkspace;
  settingsCategory: SettingsCategoryId;
  themeScheme: 'light' | 'dark' | undefined;
  view: ViewMode;
}): JSX.Element {
  const {
    approvalRequest,
    decideApproval,
    dismissError,
    runtimeError,
    shareDialog,
    unshareSessionById,
  } = mcp;
  const {
    busy,
    cancelCloseAllSessions,
    cancelCloseRangeSessions,
    cancelCloseSession,
    cancelRename,
    closeAllSessions,
    closeNewSessionModal,
    closeRangeSessions,
    closeSession,
    confirmClose,
    confirmCloseAll,
    confirmCloseRange,
    createSession,
    environment,
    isNewSessionOpen,
    renameState,
    sessions,
    submitRename,
    updateRenameValue,
  } = session;

  return (
    <>
      {view === 'settings' && (
        <SettingsWorkspace
          activeCategory={settingsCategory}
          api={api}
          hasUpdate={hasUpdate}
          onBack={onBack}
          onGeneralSettingsChanged={onGeneralSettingsChanged}
          onSelectCategory={onSelectCategory}
          onSharedChanged={onSharedChanged}
          themeScheme={themeScheme}
        />
      )}

      {isNewSessionOpen && (
        <NewSessionModal
          environment={environment}
          onClose={closeNewSessionModal}
          onCreate={(title, shellKind) => createSession(title, shellKind)}
          sessions={sessions}
        />
      )}

      {renameState !== undefined && (
        <div
          aria-label="重命名会话"
          aria-modal="true"
          className="session-rename-backdrop"
          role="dialog"
        >
          <section className="session-rename-dialog">
            <div className="session-rename-header">
              <div>
                <p className="session-rename-eyebrow">Session Alias</p>
                <h2>重命名会话</h2>
              </div>
              <button
                aria-label="关闭重命名"
                className="session-rename-close"
                onClick={cancelRename}
                type="button"
              >
                <X size={15} />
              </button>
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void submitRename();
              }}
            >
              <label htmlFor="session-rename-input">名称</label>
              <input
                autoFocus
                id="session-rename-input"
                onChange={(event) => updateRenameValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    cancelRename();
                  }
                }}
                value={renameState.value}
              />
              <div className="session-rename-actions">
                <button onClick={cancelRename} type="button">
                  取消
                </button>
                <button disabled={busy || renameState.value.trim().length === 0} type="submit">
                  {busy ? '保存中…' : '保存'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {confirmClose !== undefined && (
        <ConfirmDialog
          confirmLabel="关闭终端"
          danger
          description={`确定关闭「${confirmClose.title}」吗？关闭后该会话的 PTY 将被终止。`}
          onCancel={cancelCloseSession}
          onConfirm={() => void closeSession(confirmClose.id)}
          open
          title="关闭终端会话"
        />
      )}

      {confirmCloseAll && (
        <ConfirmDialog
          confirmLabel="全部关闭"
          danger
          description={`确定关闭全部 ${sessions.length} 个终端会话吗？关闭后所有 PTY 将被终止。`}
          onCancel={cancelCloseAllSessions}
          onConfirm={() => void closeAllSessions()}
          open
          title="关闭全部终端会话"
        />
      )}

      {confirmCloseRange !== undefined && (
        <ConfirmDialog
          confirmLabel="关闭所选"
          danger
          description={
            confirmCloseRange.direction === 'left'
              ? '确定关闭该标签左侧的所有终端会话吗？'
              : '确定关闭该标签右侧的所有终端会话吗？'
          }
          onCancel={cancelCloseRangeSessions}
          onConfirm={() => void closeRangeSessions()}
          open
          title={confirmCloseRange.direction === 'left' ? '关闭左侧终端会话' : '关闭右侧终端会话'}
        />
      )}

      {shareDialog !== undefined && (
        <ShareDialog
          mcpStatus={shareDialog.mcpStatus}
          onClose={onCloseShareDialog}
          onOpenMcpSettings={onOpenMcpSettings}
          onUnshare={() => void unshareSessionById(shareDialog.sessionId)}
          sessionId={shareDialog.sessionId}
          terminalType={shareDialog.terminalType}
          title={shareDialog.title}
        />
      )}

      {approvalRequest !== undefined && (
        <ApprovalCard
          onDecide={(decision) => void decideApproval(decision)}
          request={approvalRequest}
          sessionTitle={
            sessions.find((candidate) => candidate.id === approvalRequest.sessionId)?.title
          }
        />
      )}

      {runtimeError !== undefined && (
        <div className="runtime-error-backdrop" role="presentation">
          <section
            aria-label="运行错误"
            aria-modal="true"
            className="runtime-error-dialog"
            role="alertdialog"
          >
            <div className="runtime-error-header">
              <div className="runtime-error-title">操作未完成</div>
              <button
                aria-label="关闭错误提示"
                className="runtime-error-close"
                onClick={dismissError}
                type="button"
              >
                <X size={16} />
              </button>
            </div>
            <div className="runtime-error-message" role="alert">
              {runtimeError}
            </div>
            <button className="runtime-error-confirm" onClick={dismissError} type="button">
              知道了
            </button>
          </section>
        </div>
      )}
    </>
  );
}
