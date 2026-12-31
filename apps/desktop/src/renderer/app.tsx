import { useCallback, useLayoutEffect, useMemo, useRef, useState, type JSX } from 'react';

import type { DesktopApi, TerminalOutputEvent } from '../preload/preload-api.js';
import { createMockDesktopApi } from './mock-api.js';
import { isInteractiveSession } from './session-selection.js';
import { SessionOverview } from './sessions/session-overview.js';
import type { SettingsCategoryId } from './settings/settings-workspace.js';
import { useHasUpdate } from './settings/use-update-state.js';
import { TerminalWorkspaceProvider } from './terminal/terminal-workspace.js';
import { CommandPalette } from './workspace/command-palette.js';
import { executeCommandPaletteItem } from './workspace/command-palette-items.js';
import { SplitPaneLayout } from './workspace/split-pane-layout.js';
import type { ViewMode } from './workspace/types.js';
import { useCommandPalette } from './workspace/use-command-palette.js';
import { useMcpWorkspace } from './workspace/use-mcp-workspace.js';
import { useSessionWorkspace, useTerminalFocus } from './workspace/use-session-workspace.js';
import { useTerminalAppearance } from './workspace/use-terminal-appearance.js';
import { useTerminalSearch } from './workspace/use-terminal-search.js';
import { useThemeState } from './workspace/use-theme-state.js';
import { useWorkspaceShortcuts } from './workspace/use-workspace-shortcuts.js';
import { WorkspaceHeader } from './workspace/workspace-header.js';
import { WorkspaceDismissBackdrop, WorkspaceOverlays } from './workspace/workspace-overlays.js';

let browserMockApi: DesktopApi | undefined;

function getApi(): DesktopApi {
  if (window.synapseTerm !== undefined) return window.synapseTerm;
  if (window.location.protocol === 'file:' || navigator.userAgent.includes('Electron/')) {
    throw new Error('无法加载桌面服务，请重新加载窗口。');
  }
  browserMockApi ??= createMockDesktopApi();
  return browserMockApi;
}

export function App(): JSX.Element {
  const api = useMemo(getApi, []);
  const hasUpdate = useHasUpdate(api.updates);
  const isMac =
    api.platform === 'darwin' ||
    (api.platform === undefined &&
      typeof navigator !== 'undefined' &&
      /Mac/i.test(navigator.platform));
  const desktopPlatform = isMac ? 'darwin' : api.platform === 'win32' ? 'win32' : undefined;
  const [view, setView] = useState<ViewMode>('workspace');
  const [isOverviewOpen, setIsOverviewOpen] = useState(false);
  const [settingsCategory, setSettingsCategory] = useState<SettingsCategoryId>('appearance');
  const { focusSignal, requestTerminalFocus } = useTerminalFocus();
  const menuRef = useRef<HTMLDivElement>(null);
  const selectedCloseTrigger = useRef<HTMLButtonElement>(null);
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
  // Sharing 列表快照可能晚于退出通知到达，终态以本地 Session 摘要为准。
  const sharedSessionIds = new Set(
    session.sessions
      .filter((item) => isInteractiveSession(item) && mcp.sharedSessionIds.has(item.id))
      .map((item) => item.id),
  );
  const search = useTerminalSearch({
    closeTransientOverlays: session.closeTransientOverlays,
    hasActiveSession: session.activeSession !== undefined,
    inputRef: terminalSearchInputRef,
    requestTerminalFocus,
  });
  const themeState = useThemeState(api);
  const terminalAppearance = useTerminalAppearance(api);

  const hasBlockingModal =
    session.isNewSessionOpen ||
    session.renameState !== undefined ||
    session.confirmClose !== undefined ||
    session.batchConfirmation !== undefined ||
    mcp.shareDialog !== undefined ||
    mcp.approvalRequest !== undefined ||
    mcp.runtimeError !== undefined;

  useLayoutEffect(() => {
    const trigger = selectedCloseTrigger.current;
    if (hasBlockingModal || !trigger) return;
    selectedCloseTrigger.current = null;
    if (view !== 'workspace' || !isOverviewOpen) return;
    const target =
      trigger.isConnected && !trigger.disabled
        ? trigger
        : document.querySelector<HTMLInputElement>('[data-session-overview] [role="combobox"]');
    target?.focus({ preventScroll: true });
  }, [hasBlockingModal, isOverviewOpen, view]);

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

  const palette = useCommandPalette({
    actions: {
      backToWorkspace,
      openNewSession: session.openNewSessionModal,
      openSearch: search.openSearch,
      openSettings,
      requestCloseAllSessions: session.openCloseAllConfirmation,
      requestCloseSession: session.requestCloseConfirmation,
      requestRename: session.requestRename,
      requestTerminalFocus,
      selectSession: session.selectSession,
      setFontSize: terminalAppearance.setFontSize,
      splitPane: (direction) => void session.splitFocusedPane(direction),
      toggleAllSessions: session.toggleAllSessions,
      shareSession: mcp.openShareDialog,
      unshareSession: mcp.unshareSessionById,
    },
    activeSession: session.activeSession,
    isMac,
    requestTerminalFocus,
    sessions: session.sessions,
    shortcutPreset: terminalAppearance.shortcutPreset,
    sharedSessionIds,
    view,
  });

  useWorkspaceShortcuts({
    activeSession: session.activeSession,
    backToWorkspace,
    busy: session.busy,
    isAllSessionsOpen: session.isAllSessionsOpen,
    isSessionMenuOpen: session.contextMenu !== undefined,
    shortcutPreset: terminalAppearance.shortcutPreset,
    toggleAllSessions: session.toggleAllSessions,
    closeCommandPalette: palette.close,
    closeSearch: search.closeSearch,
    dismissTransientPanels: session.dismissTransientPanels,
    hasBlockingModal,
    isCommandPaletteOpen: palette.isOpen,
    isMac,
    isSearchOpen: search.isSearchOpen,
    onMovePaneFocus: session.movePaneFocus,
    onSplitPane: (direction) => void session.splitFocusedPane(direction),
    openCommandPalette: palette.open,
    openNewSessionModal: session.openNewSessionModal,
    openSearch: search.openSearch,
    openSettings,
    requestCloseConfirmation: session.requestCloseConfirmation,
    resetFontSize: terminalAppearance.resetFontSize,
    selectSession: session.selectSession,
    sessions: session.sessions,
    view,
    zoomIn: terminalAppearance.zoomIn,
    zoomOut: terminalAppearance.zoomOut,
  });

  const closeShareDialog = useCallback((): void => {
    mcp.dismissShareDialog();
    requestTerminalFocus();
  }, [mcp.dismissShareDialog, requestTerminalFocus]);

  const openMcpSettingsFromShareDialog = useCallback((): void => {
    mcp.dismissShareDialog();
    openSettings('mcp');
  }, [mcp.dismissShareDialog, openSettings]);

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
          isMac={isMac}
          isOverviewOpen={isOverviewOpen}
          layout={session.layout}
          menuRef={menuRef}
          onCloseAllFromPopover={session.closeAllFromPopover}
          onCloseAllRequest={session.openCloseAllConfirmation}
          onCloseCurrentFromContextMenu={session.closeCurrentFromContextMenu}
          onCloseRangeFromContextMenu={session.closeRangeFromContextMenu}
          onCloseSession={session.requestCloseConfirmation}
          onDismissAllSessions={session.closeTransientOverlays}
          onDismissContextMenu={session.dismissContextMenu}
          onOpenNewSession={session.openNewSessionModal}
          onOpenOverview={() => {
            session.closeTransientOverlays();
            setIsOverviewOpen(true);
          }}
          onOpenSessionMenu={session.openSessionMenu}
          onOpenSettings={() => openSettings()}
          onRenameFromContextMenu={session.openRenameFromContextMenu}
          onRequestRename={session.requestRename}
          onSelectSession={session.selectSession}
          onSessionQueryChange={session.setSessionSearch}
          onShareFromContextMenu={session.shareFromContextMenu}
          onShowSessionAlongside={session.showSessionAlongside}
          onToggleAllSessions={session.toggleAllSessions}
          onUnshareSession={mcp.unshareSessionById}
          sessionQuery={session.sessionSearch}
          sessions={session.sessions}
          sharedSessionIds={sharedSessionIds}
          unseenSessionIds={session.unseenSessionIds}
        />
        <TerminalWorkspaceProvider
          api={api}
          sessions={session.sessions}
          appearance={terminalAppearance.appearance}
          themeState={themeState}
          outputHistoryRef={outputHistoryRef}
          focusSignal={focusSignal}
          searchCommand={search.searchCommand}
        >
          <div className="session-workspace-content">
            {isOverviewOpen && (
              <SessionOverview
                activeSessionId={session.activeSessionId}
                onClose={() => {
                  setIsOverviewOpen(false);
                  requestTerminalFocus();
                  if (session.sessions.length === 0) {
                    document
                      .querySelector<HTMLElement>('button[aria-label="快速新建终端会话"]')
                      ?.focus({ preventScroll: true });
                  }
                }}
                onOpenMenu={session.openSessionMenu}
                onRequestCloseSelected={(ids, trigger) => {
                  selectedCloseTrigger.current = trigger;
                  session.requestCloseSelected(ids);
                }}
                onSelect={session.selectSession}
                sessions={session.sessions}
                sharedSessionIds={sharedSessionIds}
                unseenSessionIds={session.unseenSessionIds}
              />
            )}
            <SplitPaneLayout
              api={api}
              appearance={terminalAppearance.appearance}
              busy={session.busy}
              executions={mcp.executions}
              focusSignal={focusSignal}
              focusedPaneId={session.focusedPaneId}
              isMac={isMac}
              shortcutPreset={terminalAppearance.shortcutPreset}
              isSearchOpen={search.isSearchOpen}
              layout={session.layout}
              onClosePane={session.requestClosePane}
              onCloseSession={session.requestCloseConfirmation}
              onFocusPane={session.focusPane}
              onOpenNewSession={session.openNewSessionModal}
              onRestartSession={session.restartSession}
              restartingSessionId={session.restartingSessionId}
              onSearchClose={search.closeSearch}
              onSearchQueryChange={search.setTerminalSearch}
              onSearchResults={search.setSearchResults}
              onSearchStep={search.triggerSearchStep}
              onSplitPane={(direction) => void session.splitFocusedPane(direction)}
              onSplitRatioChange={session.changeSplitRatio}
              outputHistoryRef={outputHistoryRef}
              searchInputRef={terminalSearchInputRef}
              searchQuery={search.terminalSearch}
              searchResults={search.searchResults}
              sessions={session.sessions}
              themeState={themeState}
              view={view}
            />
          </div>
        </TerminalWorkspaceProvider>
        <WorkspaceDismissBackdrop
          onDismiss={session.closeTransientOverlays}
          visible={session.isAllSessionsOpen || session.contextMenu !== undefined}
        />
      </div>
      <WorkspaceOverlays
        api={api}
        hasUpdate={hasUpdate}
        mcp={{ ...mcp, sharedSessionIds }}
        onBack={backToWorkspace}
        onCloseShareDialog={closeShareDialog}
        onGeneralSettingsChanged={terminalAppearance.applyGeneralSettings}
        onOpenMcpSettings={openMcpSettingsFromShareDialog}
        onSelectCategory={setSettingsCategory}
        onSharedChanged={mcp.replaceSharedSessions}
        session={session}
        settingsCategory={settingsCategory}
        terminalAppearance={terminalAppearance.appearance}
        themeScheme={themeState?.scheme}
        view={view}
      />
      {palette.isOpen && (
        <CommandPalette
          items={palette.items}
          onClose={() => palette.close()}
          onRun={(item) => {
            palette.close({ restoreFocus: false });
            executeCommandPaletteItem(item);
          }}
        />
      )}
    </div>
  );
}
