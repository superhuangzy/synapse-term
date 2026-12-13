import { useCallback, useMemo, useRef, useState, type JSX } from 'react';

import type { DesktopApi, TerminalOutputEvent } from '../preload/preload-api.js';
import { createMockDesktopApi } from './mock-api.js';
import type { SettingsCategoryId } from './settings/settings-workspace.js';
import { useUpdateState } from './settings/use-update-state.js';
import { TerminalPane } from './workspace/terminal-pane.js';
import type { ViewMode } from './workspace/types.js';
import { useMcpWorkspace } from './workspace/use-mcp-workspace.js';
import { useSessionWorkspace, useTerminalFocus } from './workspace/use-session-workspace.js';
import { useTerminalSearch } from './workspace/use-terminal-search.js';
import { useThemeState } from './workspace/use-theme-state.js';
import { useWorkspaceShortcuts } from './workspace/use-workspace-shortcuts.js';
import { WorkspaceHeader } from './workspace/workspace-header.js';
import { WorkspaceDismissBackdrop, WorkspaceOverlays } from './workspace/workspace-overlays.js';

let browserMockApi: DesktopApi | undefined;

function getApi(): DesktopApi {
  if (window.synapseTerm !== undefined) return window.synapseTerm;
  browserMockApi ??= createMockDesktopApi();
  return browserMockApi;
}

export function App(): JSX.Element {
  const api = useMemo(getApi, []);
  const { state: updateState } = useUpdateState(api.updates);
  const isMac =
    api.platform === 'darwin' ||
    (api.platform === undefined &&
      typeof navigator !== 'undefined' &&
      /Mac/i.test(navigator.platform));
  const desktopPlatform = isMac ? 'darwin' : api.platform === 'win32' ? 'win32' : undefined;
  const [view, setView] = useState<ViewMode>('workspace');
  const [settingsCategory, setSettingsCategory] = useState<SettingsCategoryId>('appearance');
  const { focusSignal, requestTerminalFocus } = useTerminalFocus();
  const menuRef = useRef<HTMLDivElement>(null);
  const terminalSearchInputRef = useRef<HTMLInputElement>(null);
  const outputHistoryRef = useRef(new Map<string, TerminalOutputEvent[]>());

  const mcp = useMcpWorkspace(api, requestTerminalFocus);
  const session = useSessionWorkspace(api, {
    loadPendingApproval: mcp.loadPendingApproval,
    menuRef,
    openShareDialog: mcp.openShareDialog,
    outputHistoryRef,
    pruneSharedSessions: mcp.pruneSharedSessions,
    refreshSharedSessions: mcp.refreshSharedSessions,
    removeSharedSession: mcp.removeSharedSession,
    reportError: mcp.reportError,
    requestTerminalFocus,
  });
  const search = useTerminalSearch({
    closeTransientOverlays: session.closeTransientOverlays,
    inputRef: terminalSearchInputRef,
    requestTerminalFocus,
    sessionsCount: session.sessions.length,
  });
  const themeState = useThemeState(api);

  const hasBlockingModal =
    session.isNewSessionOpen ||
    session.renameState !== undefined ||
    session.confirmClose !== undefined ||
    session.confirmCloseAll ||
    session.confirmCloseRange !== undefined ||
    mcp.shareDialog !== undefined ||
    mcp.approvalRequest !== undefined ||
    mcp.runtimeError !== undefined;

  const openSettings = useCallback(
    (category?: SettingsCategoryId): void => {
      session.closeTransientOverlays();
      if (category !== undefined) setSettingsCategory(category);
      setView('settings');
    },
    [session.closeTransientOverlays],
  );

  const backToWorkspace = useCallback((): void => {
    setView('workspace');
    requestTerminalFocus();
  }, [requestTerminalFocus]);

  useWorkspaceShortcuts({
    activeSession: session.activeSession,
    backToWorkspace,
    closeSearch: search.closeSearch,
    dismissTransientPanels: session.dismissTransientPanels,
    hasBlockingModal,
    isMac,
    isSearchOpen: search.isSearchOpen,
    openNewSessionModal: session.openNewSessionModal,
    openSearch: search.openSearch,
    openSettings,
    requestCloseConfirmation: session.requestCloseConfirmation,
    selectSession: session.selectSession,
    sessions: session.sessions,
    setFontSize: session.setFontSize,
    view,
  });

  const closeShareDialog = useCallback((): void => {
    mcp.dismissShareDialog();
    requestTerminalFocus();
  }, [mcp.dismissShareDialog, requestTerminalFocus]);

  const openMcpSettingsFromShareDialog = useCallback((): void => {
    mcp.dismissShareDialog();
    openSettings('mcp');
  }, [mcp.dismissShareDialog, openSettings]);

  const activeExecution =
    session.activeSession === undefined ? undefined : mcp.executions.get(session.activeSession.id);
  const hasUpdate = Boolean(updateState?.candidate);

  return (
    <div
      className="prototype-shell relative flex h-screen flex-col overflow-hidden bg-background font-sans text-foreground"
      data-desktop-platform={desktopPlatform}
    >
      <div
        className="prototype-workspace-view flex min-h-0 flex-1 flex-col"
        hidden={view !== 'workspace'}
      >
        <WorkspaceHeader
          activeSession={session.activeSession}
          activeSessionId={session.activeSessionId}
          contextMenu={session.contextMenu}
          executions={mcp.executions}
          hasUpdate={hasUpdate}
          isAllSessionsOpen={session.isAllSessionsOpen}
          menuRef={menuRef}
          onCloseAllFromPopover={session.closeAllFromPopover}
          onCloseAllRequest={session.openCloseAllConfirmation}
          onCloseCurrentFromContextMenu={session.closeCurrentFromContextMenu}
          onCloseRangeFromContextMenu={session.closeRangeFromContextMenu}
          onCloseSession={session.setConfirmClose}
          onDismissAllSessions={session.closeTransientOverlays}
          onDismissContextMenu={session.dismissContextMenu}
          onOpenNewSession={session.openNewSessionModal}
          onOpenSessionMenu={session.openSessionMenu}
          onOpenSettings={() => openSettings()}
          onRenameFromContextMenu={session.openRenameFromContextMenu}
          onRequestRename={session.requestRename}
          onSelectSession={session.selectSession}
          onSessionQueryChange={session.setSessionSearch}
          onShareFromContextMenu={session.shareFromContextMenu}
          onToggleAllSessions={session.toggleAllSessions}
          onUnshareSession={mcp.unshareSessionById}
          sessionQuery={session.sessionSearch}
          sessions={session.sessions}
          sharedSessionIds={mcp.sharedSessionIds}
        />
        <TerminalPane
          activeExecution={activeExecution}
          activeSession={session.activeSession}
          api={api}
          busy={session.busy}
          focusSignal={focusSignal}
          fontSize={session.fontSize}
          isSearchOpen={search.isSearchOpen}
          onCloseSession={session.setConfirmClose}
          onOpenNewSession={session.openNewSessionModal}
          onRestartSession={session.restartSession}
          onSearchClose={search.closeSearch}
          onSearchQueryChange={search.setTerminalSearch}
          onSearchResults={search.setSearchResults}
          onSearchStep={search.triggerSearchStep}
          outputHistoryRef={outputHistoryRef}
          searchCommand={search.searchCommand}
          searchInputRef={terminalSearchInputRef}
          searchQuery={search.terminalSearch}
          searchResults={search.searchResults}
          sessions={session.sessions}
          themeState={themeState}
          view={view}
        />
        <WorkspaceDismissBackdrop
          onDismiss={session.closeTransientOverlays}
          visible={session.isAllSessionsOpen || session.contextMenu !== undefined}
        />
      </div>
      <WorkspaceOverlays
        api={api}
        hasUpdate={hasUpdate}
        mcp={mcp}
        onBack={backToWorkspace}
        onCloseShareDialog={closeShareDialog}
        onOpenMcpSettings={openMcpSettingsFromShareDialog}
        onSelectCategory={setSettingsCategory}
        onSharedChanged={mcp.replaceSharedSessions}
        session={session}
        settingsCategory={settingsCategory}
        themeScheme={themeState?.scheme}
        view={view}
      />
    </div>
  );
}
