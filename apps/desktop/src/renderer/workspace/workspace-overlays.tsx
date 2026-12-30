import { Pencil, Share2, Unlink, X } from 'lucide-react';
import { useCallback, useRef, type JSX, type RefObject } from 'react';

import type {
  DesktopApi,
  GeneralSettings,
  SharedMcpSession,
  SessionSummary,
} from '../../preload/preload-api.js';
import { cycleDialogFocus } from '../feedback/dialog-navigation.js';
import { ConfirmDialog } from '../feedback/index.js';
import { ApprovalCard } from '../mcp/approval-card.js';
import { ShareDialog } from '../mcp/share-dialog.js';
import { AllSessionsPopover, NewSessionModal } from '../sessions/index.js';
import { SessionPaneMenuItems } from '../sessions/session-pane-menu-items.js';
import { SettingsWorkspace, type SettingsCategoryId } from '../settings/settings-workspace.js';
import { isImeKey } from './ime.js';
import { findSessionPane, type LayoutNode, type PaneDirection } from './layout/pane-tree.js';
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
  onOpenOverview,
  onRenameFromContextMenu,
  onSelectSession,
  onSessionQueryChange,
  onShareFromContextMenu,
  onShowSessionAlongside,
  onUnshareSession,
  sessionQuery,
  sessions,
  sharedSessionIds,
  unseenSessionIds,
}: {
  activeSessionId: string;
  contextMenu: ContextMenuState | undefined;
  isAllSessionsOpen: boolean;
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
  onOpenOverview?: (() => void) | undefined;
  onRenameFromContextMenu: () => void;
  onSelectSession: (sessionId: string, options?: { focusTerminal?: boolean }) => void;
  onSessionQueryChange: (query: string) => void;
  onShareFromContextMenu: () => Promise<void>;
  onShowSessionAlongside: (sessionId: string, direction: PaneDirection) => void;
  onUnshareSession: (sessionId: string) => Promise<void>;
  sessionQuery: string;
  sessions: SessionSummary[];
  sharedSessionIds: Set<string>;
  unseenSessionIds: ReadonlySet<string>;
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
          <SessionPaneMenuItems
            activeSessionId={activeSessionId}
            layout={layout}
            onShowSessionAlongside={onShowSessionAlongside}
            sessionId={contextMenu.sessionId}
          />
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
          isOverviewOpen={isOverviewOpen}
          onClose={(sessionId) => {
            const session = sessions.find((candidate) => candidate.id === sessionId);
            if (session !== undefined) {
              onDismissAllSessions();
              onCloseSession(session);
            }
          }}
          onCloseAll={onCloseAllFromPopover}
          onOpenOverview={onOpenOverview}
          onQueryChange={onSessionQueryChange}
          onSelect={(session) => {
            onSelectSession(session.id);
            onDismissAllSessions();
          }}
          query={sessionQuery}
          sessions={sessions}
          unseenSessionIds={unseenSessionIds}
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
  onGeneralSettingsChanged: (settings: GeneralSettings, appearanceChanged: boolean) => void;
  onOpenMcpSettings: () => void;
  onSelectCategory: (category: SettingsCategoryId) => void;
  onSharedChanged: (shared: readonly SharedMcpSession[]) => void;
  session: SessionWorkspace;
  settingsCategory: SettingsCategoryId;
  themeScheme: 'light' | 'dark' | undefined;
  view: ViewMode;
}): JSX.Element {
  const composingRename = useRef(false);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const readApprovalMode = useCallback(
    async () => (await api.mcp.getSettings()).approvalMode,
    [api],
  );
  const {
    approvalRequest,
    decideApproval,
    dismissError: clearError,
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
  const dismissError = (): void => {
    renameInputRef.current?.focus();
    clearError();
  };

  // 顶层关闭确认先结算，再处理运行错误、待决审批和共享信息窗口。
  const confirmingClose =
    confirmClose !== undefined || confirmCloseAll || confirmCloseRange !== undefined;
  const canShowApproval = !confirmingClose && runtimeError === undefined;
  const describeTab = (sessionId: string): string => {
    const index = sessions.findIndex((item) => item.id === sessionId);
    const target = sessions[index];
    return target ? `第 ${index + 1} 个标签「${target.title}」` : '已移除的标签';
  };
  const closeEffect = (): string => {
    if (sessions.length === 1) return '工作区将回到空状态。';
    if (session.closingPane) {
      return session.layout.type === 'split'
        ? '该窗格将折叠。'
        : '窗格将留空，可从标签中选择其他会话。';
    }
    if (confirmClose && findSessionPane(session.layout, confirmClose.id)) {
      if (session.layout.type === 'pane') return '工作区将显示其他会话。';
      return '保留窗格布局，其他窗格仍有会话时，此处将保留空窗格。';
    }
    return '当前窗格布局不变。';
  };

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
          preferredShellKind={session.preferredShellKind}
          retryShellDetection={session.retryShellDetection}
          sessions={sessions}
          shellDetection={session.shellDetection}
        />
      )}

      {renameState !== undefined && (
        <div
          aria-label="重命名会话"
          aria-modal="true"
          className="session-rename-backdrop"
          onKeyDown={(event) => {
            if (isImeKey(event.nativeEvent)) return;
            cycleDialogFocus(event);
            if (event.key === 'Escape') {
              event.preventDefault();
              cancelRename();
            }
          }}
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
                if (!composingRename.current && !busy) void submitRename();
              }}
            >
              <label htmlFor="session-rename-input">名称</label>
              <input
                autoFocus
                id="session-rename-input"
                ref={renameInputRef}
                onChange={(event) => updateRenameValue(event.target.value)}
                onCompositionStart={() => {
                  composingRename.current = true;
                }}
                onCompositionEnd={() => {
                  composingRename.current = false;
                }}
                onBlur={() => {
                  composingRename.current = false;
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
          description={`确定关闭${describeTab(confirmClose.id)}吗？该会话的 PTY 将被终止。${closeEffect()}`}
          onCancel={cancelCloseSession}
          onConfirm={() => closeSession(confirmClose.id)}
          open
          title="关闭终端会话"
        />
      )}

      {confirmCloseAll && (
        <ConfirmDialog
          confirmLabel="全部关闭"
          danger
          description={`确定关闭全部 ${sessions.length} 个终端会话吗？所有 PTY 将被终止，工作区将回到空状态。`}
          onCancel={cancelCloseAllSessions}
          onConfirm={closeAllSessions}
          open
          title="关闭全部终端会话"
        />
      )}

      {confirmCloseRange !== undefined && (
        <ConfirmDialog
          confirmLabel="关闭所选"
          danger
          description={`确定关闭${describeTab(confirmCloseRange.sessionId)}${confirmCloseRange.direction === 'left' ? '左侧' : '右侧'}的所有终端会话吗？这些会话的 PTY 将被终止，保留窗格布局。`}
          onCancel={cancelCloseRangeSessions}
          onConfirm={closeRangeSessions}
          open
          title={confirmCloseRange.direction === 'left' ? '关闭左侧终端会话' : '关闭右侧终端会话'}
        />
      )}

      {shareDialog !== undefined && (
        <ShareDialog
          key={shareDialog.sessionId}
          active={canShowApproval && approvalRequest === undefined}
          mcpStatus={shareDialog.mcpStatus}
          readApprovalMode={readApprovalMode}
          onClose={onCloseShareDialog}
          onOpenMcpSettings={onOpenMcpSettings}
          onUnshare={() => unshareSessionById(shareDialog.sessionId)}
          sessionId={shareDialog.sessionId}
          terminalType={shareDialog.terminalType}
          title={shareDialog.title}
        />
      )}

      {approvalRequest !== undefined && (
        <ApprovalCard
          key={approvalRequest.id}
          active={canShowApproval}
          onDecide={decideApproval}
          request={approvalRequest}
          sessionTitle={
            sessions.find((candidate) => candidate.id === approvalRequest.sessionId)?.title
          }
        />
      )}

      {runtimeError !== undefined && !confirmingClose && (
        <div className="runtime-error-backdrop" role="presentation">
          <section
            aria-label="运行错误"
            aria-modal="true"
            className="runtime-error-dialog"
            onKeyDown={(event) => {
              if (isImeKey(event.nativeEvent)) return;
              cycleDialogFocus(event);
              if (event.key === 'Escape') {
                event.preventDefault();
                dismissError();
              }
            }}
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
            <button
              autoFocus
              className="runtime-error-confirm"
              onClick={dismissError}
              type="button"
            >
              知道了
            </button>
          </section>
        </div>
      )}
    </>
  );
}
