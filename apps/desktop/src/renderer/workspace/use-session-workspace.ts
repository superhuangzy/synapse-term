import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

import type {
  DesktopApi,
  SessionEnvironment,
  SessionLaunchInput,
  SessionSummary,
  TerminalOutputEvent,
} from '../../preload/preload-api.js';
import { errorMessageZh } from '../i18n/zh-cn.js';
import { buildSessionLaunch } from '../session-launch.js';
import { chooseInitialSessionId, isInteractiveSession } from '../session-selection.js';
import {
  closeFailureMessageZh,
  settleSessionClosures,
  type SessionCloseFailure,
} from '../sessions/session-close.js';
import type { PaneFocusDirection } from './layout/pane-focus.js';
import type { LayoutNode, PaneDirection, SplitPath } from './layout/pane-tree.js';
import type {
  CloseRangeDirection,
  CloseRangeState,
  ContextMenuState,
  RenameState,
} from './types.js';
import { useWorkspaceLayout } from './use-workspace-layout.js';

/**
 * 终端聚焦信号：Session 操作与审批裁决共用。由组合层先建立，再传给各领域 hook。
 */
export function useTerminalFocus(): {
  focusSignal: number;
  requestTerminalFocus: () => void;
} {
  const [focusSignal, setFocusSignal] = useState(0);
  const requestTerminalFocus = useCallback((): void => {
    setFocusSignal((count) => count + 1);
  }, []);
  return { focusSignal, requestTerminalFocus };
}

export interface SessionWorkspaceOptions {
  loadPendingApproval: () => void;
  menuRef: RefObject<HTMLDivElement | null>;
  openShareDialog: (session: SessionSummary) => Promise<void>;
  outputHistoryRef: RefObject<Map<string, TerminalOutputEvent[]>>;
  pruneSharedSessions: (closedIds: readonly string[]) => void;
  refreshSharedSessions: () => Promise<void>;
  removeSharedSession: (sessionId: string) => void;
  reportError: (message: string) => void;
  requestTerminalFocus: () => void;
}

export interface SessionWorkspace {
  activeSession: SessionSummary | undefined;
  activeSessionId: string;
  busy: boolean;
  cancelCloseAllSessions: () => void;
  cancelCloseRangeSessions: () => void;
  cancelCloseSession: () => void;
  cancelRename: () => void;
  changeSplitRatio: (path: SplitPath, ratio: number) => void;
  closeAllFromPopover: () => void;
  closeAllSessions: () => Promise<void>;
  closeNewSessionModal: () => void;
  closeRangeSessions: () => Promise<void>;
  closeSession: (sessionId: string) => Promise<void>;
  closeTransientOverlays: () => void;
  confirmClose: SessionSummary | undefined;
  confirmCloseAll: boolean;
  confirmCloseRange: CloseRangeState | undefined;
  contextMenu: ContextMenuState | undefined;
  createSession: (
    title: string,
    shellKind: SessionEnvironment['shells'][number]['kind'],
  ) => Promise<void>;
  dismissContextMenu: () => void;
  dismissTransientPanels: () => void;
  environment: SessionEnvironment;
  focusedPaneId: string;
  focusPane: (paneId: string, options?: { focusTerminal?: boolean }) => void;
  isAllSessionsOpen: boolean;
  isNewSessionOpen: boolean;
  layout: LayoutNode;
  movePaneFocus: (direction: PaneFocusDirection) => void;
  openCloseAllConfirmation: () => void;
  openNewSessionModal: () => void;
  openRenameFromContextMenu: () => void;
  openSessionMenu: (sessionId: string, x: number, y: number) => void;
  renameState: RenameState | undefined;
  requestCloseConfirmation: (session: SessionSummary) => void;
  requestClosePane: (paneId: string) => void;
  requestRename: (session: SessionSummary) => void;
  restartSession: (session: SessionSummary) => Promise<void>;
  selectSession: (sessionId: string, options?: { focusTerminal?: boolean }) => void;
  sessionSearch: string;
  sessions: SessionSummary[];
  setSessionSearch: (query: string) => void;
  shareFromContextMenu: () => Promise<void>;
  splitFocusedPane: (direction: PaneDirection) => Promise<void>;
  submitRename: () => Promise<void>;
  toggleAllSessions: () => void;
  updateRenameValue: (value: string) => void;
  closeCurrentFromContextMenu: () => void;
  closeRangeFromContextMenu: (direction: CloseRangeDirection) => void;
}

/**
 * Session 工作区：列表、活动 Session、环境、输出历史与创建/关闭/重启/重命名。
 * 异步顺序、`finally` 语义与 effect 依赖数组均保持 app.tsx 原实现。
 */
export function useSessionWorkspace(
  api: DesktopApi,
  {
    loadPendingApproval,
    menuRef,
    openShareDialog,
    outputHistoryRef,
    pruneSharedSessions,
    refreshSharedSessions,
    removeSharedSession,
    reportError,
    requestTerminalFocus,
  }: SessionWorkspaceOptions,
): SessionWorkspace {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState('');
  const [environment, setEnvironment] = useState<SessionEnvironment>({ home: '', shells: [] });
  const [isNewSessionOpen, setIsNewSessionOpen] = useState(false);
  const [isAllSessionsOpen, setIsAllSessionsOpen] = useState(false);
  const [sessionSearch, setSessionSearch] = useState('');
  const [renameState, setRenameState] = useState<RenameState | undefined>();
  const [contextMenu, setContextMenu] = useState<ContextMenuState | undefined>();
  const [confirmClose, setConfirmClose] = useState<SessionSummary | undefined>();
  const [confirmCloseAll, setConfirmCloseAll] = useState(false);
  const [confirmCloseRange, setConfirmCloseRange] = useState<CloseRangeState | undefined>();
  const [busy, setBusy] = useState(false);
  const workspaceLayout = useWorkspaceLayout();
  const pendingPaneCloseRef = useRef<{ paneId: string; sessionId: string } | undefined>(undefined);

  const selectSession = useCallback(
    (sessionId: string, options?: { focusTerminal?: boolean }): void => {
      const paneId = workspaceLayout.focusSessionPane(sessionId);
      if (paneId === undefined) {
        workspaceLayout.bindSessionToPane(workspaceLayout.focusedPaneId, sessionId);
      }
      setActiveSessionId(sessionId);
      if (options?.focusTerminal !== false) requestTerminalFocus();
    },
    [requestTerminalFocus, workspaceLayout],
  );

  const closeTransientOverlays = useCallback((): void => {
    setIsAllSessionsOpen(false);
    setContextMenu(undefined);
  }, []);

  const dismissContextMenu = useCallback((): void => {
    setContextMenu(undefined);
  }, []);

  const refreshSessions = useCallback(async (): Promise<void> => {
    try {
      setSessions(await api.sessions.list());
    } catch (error) {
      reportError(errorMessageZh(error));
    }
  }, [api, reportError]);

  useEffect(() => {
    void refreshSessions();
    void refreshSharedSessions();
    void api.sessions
      .environment()
      .then(setEnvironment)
      .catch((error: unknown) => reportError(errorMessageZh(error)));
    loadPendingApproval();
  }, [api, loadPendingApproval, refreshSessions, refreshSharedSessions, reportError]);

  useEffect(
    () =>
      api.sessions.onChanged((session) => {
        setSessions((current) => {
          const index = current.findIndex((item) => item.id === session.id);
          if (index < 0) return [...current, session];
          const next = [...current];
          next[index] = session;
          return next;
        });
        if (!isInteractiveSession(session)) void refreshSharedSessions();
      }),
    [api, refreshSharedSessions],
  );

  // 清理已关闭 Session 的绑定，保证窗格不显示不存在的 Session。
  useEffect(() => {
    workspaceLayout.retainSessions(new Set(sessions.map((session) => session.id)));
  }, [sessions, workspaceLayout.retainSessions]);

  // 首次加载或布局完全未绑定时，把初始 Session 放入焦点窗格。
  useEffect(() => {
    if (sessions.length === 0 || workspaceLayout.hasBoundSession) return;
    const initialSessionId = chooseInitialSessionId(sessions, activeSessionId);
    if (initialSessionId === '') return;
    workspaceLayout.bindSessionToPane(workspaceLayout.focusedPaneId, initialSessionId);
  }, [
    activeSessionId,
    sessions,
    workspaceLayout.bindSessionToPane,
    workspaceLayout.focusedPaneId,
    workspaceLayout.hasBoundSession,
  ]);

  // 焦点窗格的 Session 即活动 Session；空窗格没有活动 Session。
  useEffect(() => {
    const focusedSessionId = workspaceLayout.focusedSessionId ?? '';
    if (focusedSessionId !== activeSessionId) setActiveSessionId(focusedSessionId);
  }, [activeSessionId, workspaceLayout.focusedSessionId]);

  // 所有 Session 关闭后回到单窗格空状态，不保留多余空窗格。
  useEffect(() => {
    workspaceLayout.resetIfEmpty(sessions.length > 0);
  }, [sessions.length, workspaceLayout.layout, workspaceLayout.resetIfEmpty]);

  const activeSession = sessions.find((session) => session.id === activeSessionId);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu || !contextMenu) return;
    menu.style.left = `${Math.max(8, Math.min(contextMenu.x, window.innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(contextMenu.y, window.innerHeight - menu.offsetHeight - 8))}px`;
    menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
  }, [contextMenu, menuRef]);

  useEffect(
    () =>
      api.terminal.onOutput((event) => {
        const list = outputHistoryRef.current.get(event.sessionId) ?? [];
        if (list.length >= 4096) list.shift();
        list.push(event);
        outputHistoryRef.current.set(event.sessionId, list);
      }),
    [api, outputHistoryRef],
  );

  const closeNewSessionModal = useCallback((): void => {
    setIsNewSessionOpen(false);
    requestTerminalFocus();
  }, [requestTerminalFocus]);

  const dismissTransientPanels = useCallback((): void => {
    setContextMenu(undefined);
    setRenameState(undefined);
    setIsAllSessionsOpen(false);
  }, []);

  const openNewSessionModal = useCallback((): void => {
    closeTransientOverlays();
    setIsNewSessionOpen(true);
  }, [closeTransientOverlays]);

  const requestCloseConfirmation = useCallback(
    (session: SessionSummary): void => {
      pendingPaneCloseRef.current = undefined;
      closeTransientOverlays();
      setConfirmClose(session);
    },
    [closeTransientOverlays],
  );

  const requestClosePane = useCallback(
    (paneId: string): void => {
      const pane = workspaceLayout.leaves.find((leaf) => leaf.paneId === paneId);
      if (pane === undefined) return;
      const session = sessions.find((candidate) => candidate.id === pane.sessionId);
      if (session === undefined) {
        workspaceLayout.removePane(paneId);
        requestTerminalFocus();
        return;
      }
      pendingPaneCloseRef.current = { paneId, sessionId: session.id };
      closeTransientOverlays();
      setConfirmClose(session);
    },
    [closeTransientOverlays, requestTerminalFocus, sessions, workspaceLayout],
  );

  const requestRename = (session: SessionSummary): void => {
    setRenameState({ sessionId: session.id, value: session.title });
  };

  const toggleAllSessions = useCallback((): void => {
    setContextMenu(undefined);
    setSessionSearch('');
    setIsAllSessionsOpen((open) => !open);
  }, []);

  const openCloseAllConfirmation = useCallback((): void => {
    setContextMenu(undefined);
    setConfirmCloseAll(true);
  }, []);

  const closeAllFromPopover = useCallback((): void => {
    setIsAllSessionsOpen(false);
    setConfirmCloseAll(true);
  }, []);

  const openSessionMenu = (sessionId: string, x: number, y: number): void => {
    setIsAllSessionsOpen(false);
    setContextMenu({ sessionId, x, y });
  };

  const cancelRename = useCallback((): void => {
    setRenameState(undefined);
    requestTerminalFocus();
  }, [requestTerminalFocus]);

  const updateRenameValue = (value: string): void => {
    setRenameState((current) => (current === undefined ? undefined : { ...current, value }));
  };

  const cancelCloseSession = useCallback((): void => {
    pendingPaneCloseRef.current = undefined;
    setConfirmClose(undefined);
    requestTerminalFocus();
  }, [requestTerminalFocus]);

  const cancelCloseAllSessions = useCallback((): void => {
    setConfirmCloseAll(false);
    requestTerminalFocus();
  }, [requestTerminalFocus]);

  const cancelCloseRangeSessions = useCallback((): void => {
    setConfirmCloseRange(undefined);
    requestTerminalFocus();
  }, [requestTerminalFocus]);

  const upsertSession = useCallback((session: SessionSummary): void => {
    setSessions((current) => {
      const index = current.findIndex((item) => item.id === session.id);
      if (index < 0) return [...current, session];
      const next = [...current];
      next[index] = session;
      return next;
    });
  }, []);

  const createSession = useCallback(
    async (
      title: string,
      shellKind: SessionEnvironment['shells'][number]['kind'],
    ): Promise<void> => {
      const shell = environment.shells.find((candidate) => candidate.kind === shellKind);
      if (shell === undefined) throw new Error('未找到所选 Shell');
      const launch: SessionLaunchInput = buildSessionLaunch(
        title,
        environment.home,
        shell,
        sessions,
      );
      const created = await api.sessions.create(launch);
      upsertSession(created);
      workspaceLayout.bindSessionToPane(workspaceLayout.focusedPaneId, created.id);
      setActiveSessionId(created.id);
      setIsNewSessionOpen(false);
      requestTerminalFocus();
    },
    [api, environment, requestTerminalFocus, sessions, upsertSession, workspaceLayout],
  );

  /**
   * 拆分焦点窗格：先以当前 Session 的 Shell 与启动目录创建新 Session，
   * 成功后才修改布局树；失败时布局保持原状并由错误提示说明原因。
   */
  const splitFocusedPane = useCallback(
    async (direction: PaneDirection): Promise<void> => {
      const source = sessions.find((session) => session.id === workspaceLayout.focusedSessionId);
      if (source === undefined) return;
      const availableShells = environment.shells.filter((shell) => shell.available);
      const matched =
        availableShells.find((shell) => shell.label === source.terminalType) ?? availableShells[0];
      if (matched === undefined || !environment.home) {
        reportError('未找到可用的本地 Shell，无法拆分窗格。');
        return;
      }
      const targetPaneId = workspaceLayout.focusedPaneId;
      const newPaneId = workspaceLayout.createPaneId();
      setBusy(true);
      try {
        const launch = buildSessionLaunch(source.title, environment.home, matched, sessions);
        const created = await api.sessions.create(launch);
        upsertSession(created);
        const inserted = workspaceLayout.insertSplit(
          targetPaneId,
          direction,
          newPaneId,
          created.id,
        );
        if (!inserted) {
          await api.sessions.close(created.id).catch(() => undefined);
          outputHistoryRef.current.delete(created.id);
          setSessions((current) => current.filter((session) => session.id !== created.id));
          reportError('拆分窗格失败：目标窗格已不存在。');
          return;
        }
        setActiveSessionId(created.id);
        requestTerminalFocus();
      } catch (error) {
        reportError(errorMessageZh(error));
      } finally {
        setBusy(false);
      }
    },
    [
      api,
      environment,
      outputHistoryRef,
      reportError,
      requestTerminalFocus,
      sessions,
      upsertSession,
      workspaceLayout,
    ],
  );

  const focusPane = useCallback(
    (paneId: string, options?: { focusTerminal?: boolean }): void => {
      const focusTerminal = options?.focusTerminal !== false;
      if (paneId === workspaceLayout.focusedPaneId) {
        if (focusTerminal) requestTerminalFocus();
        return;
      }
      workspaceLayout.focusPane(paneId);
      if (focusTerminal) requestTerminalFocus();
    },
    [requestTerminalFocus, workspaceLayout],
  );

  const movePaneFocus = useCallback(
    (direction: PaneFocusDirection): void => {
      if (workspaceLayout.focusPaneInDirection(direction)) requestTerminalFocus();
    },
    [requestTerminalFocus, workspaceLayout],
  );

  const changeSplitRatio = useCallback(
    (path: SplitPath, ratio: number): void => {
      workspaceLayout.changeSplitRatio(path, ratio);
    },
    [workspaceLayout],
  );

  const restartSession = useCallback(
    async (session: SessionSummary): Promise<void> => {
      const availableShells = environment.shells.filter((shell) => shell.available);
      const matched =
        availableShells.find((shell) => shell.label === session.terminalType) ?? availableShells[0];
      if (matched === undefined || !environment.home) {
        reportError('未找到可用的本地 Shell，无法重新启动。');
        return;
      }
      setBusy(true);
      try {
        const remaining = sessions.filter((candidate) => candidate.id !== session.id);
        const launch = buildSessionLaunch(session.title, environment.home, matched, remaining);
        const created = await api.sessions.create(launch);
        await api.sessions.close(session.id).catch(() => undefined);
        outputHistoryRef.current.delete(session.id);
        setSessions((current) => [
          ...current.filter(
            (candidate) => candidate.id !== session.id && candidate.id !== created.id,
          ),
          created,
        ]);
        workspaceLayout.replaceSessionBinding(session.id, created.id);
        setActiveSessionId(created.id);
        requestTerminalFocus();
      } catch (error) {
        reportError(errorMessageZh(error));
      } finally {
        setBusy(false);
      }
    },
    [
      api,
      environment,
      outputHistoryRef,
      reportError,
      requestTerminalFocus,
      sessions,
      workspaceLayout,
    ],
  );

  const submitRename = useCallback(async (): Promise<void> => {
    if (renameState === undefined) return;
    setBusy(true);
    try {
      await api.sessions.rename(renameState.sessionId, renameState.value);
      setRenameState(undefined);
      requestTerminalFocus();
    } catch (error) {
      reportError(errorMessageZh(error));
    } finally {
      setBusy(false);
    }
  }, [api, renameState, reportError, requestTerminalFocus]);

  const closeSession = useCallback(
    async (sessionId: string): Promise<void> => {
      setConfirmClose(undefined);
      const pendingPaneClose = pendingPaneCloseRef.current;
      pendingPaneCloseRef.current = undefined;
      try {
        const closed = await api.sessions.close(sessionId);
        if (!closed) return;
        outputHistoryRef.current.delete(sessionId);
        setSessions((current) => current.filter((session) => session.id !== sessionId));
        removeSharedSession(sessionId);
        if (pendingPaneClose?.sessionId === sessionId) {
          workspaceLayout.removePane(pendingPaneClose.paneId);
        } else {
          workspaceLayout.unbindSession(sessionId);
        }
        if (activeSessionId === sessionId) setActiveSessionId('');
      } catch (error) {
        reportError(errorMessageZh(error));
      }
    },
    [activeSessionId, api, outputHistoryRef, removeSharedSession, reportError, workspaceLayout],
  );

  const applyClosedSessions = useCallback(
    (closedIds: readonly string[]): void => {
      if (closedIds.length === 0) return;
      const closedSet = new Set(closedIds);
      for (const sessionId of closedIds) outputHistoryRef.current.delete(sessionId);
      setSessions((current) => current.filter((session) => !closedSet.has(session.id)));
      pruneSharedSessions(closedIds);
      setActiveSessionId((current) => (closedSet.has(current) ? '' : current));
    },
    [outputHistoryRef, pruneSharedSessions],
  );

  const reportCloseFailures = useCallback(
    (failures: readonly SessionCloseFailure[]): void => {
      if (failures.length === 0) return;
      reportError(
        closeFailureMessageZh(
          failures,
          (sessionId) => sessions.find((session) => session.id === sessionId)?.title,
        ),
      );
    },
    [reportError, sessions],
  );

  const closeAllSessions = useCallback(async (): Promise<void> => {
    setConfirmCloseAll(false);
    const ids = sessions.map((session) => session.id);
    const { closedIds, failures } = await settleSessionClosures(ids, (sessionId) =>
      api.sessions.close(sessionId),
    );
    applyClosedSessions(closedIds);
    reportCloseFailures(failures);
  }, [api, applyClosedSessions, reportCloseFailures, sessions]);

  const closeRangeSessions = useCallback(async (): Promise<void> => {
    if (confirmCloseRange === undefined) return;
    const { sessionId, direction } = confirmCloseRange;
    setConfirmCloseRange(undefined);
    const index = sessions.findIndex((session) => session.id === sessionId);
    if (index < 0) return;
    const targetIds = sessions
      .filter((_, itemIndex) => (direction === 'left' ? itemIndex < index : itemIndex > index))
      .map((session) => session.id);
    if (targetIds.length === 0) return;
    const { closedIds, failures } = await settleSessionClosures(targetIds, (targetId) =>
      api.sessions.close(targetId),
    );
    applyClosedSessions(closedIds);
    reportCloseFailures(failures);
  }, [api, applyClosedSessions, confirmCloseRange, reportCloseFailures, sessions]);

  const openRenameFromContextMenu = (): void => {
    if (contextMenu === undefined) return;
    const session = sessions.find((candidate) => candidate.id === contextMenu.sessionId);
    if (session !== undefined) setRenameState({ sessionId: session.id, value: session.title });
    setContextMenu(undefined);
  };

  const shareFromContextMenu = async (): Promise<void> => {
    if (contextMenu === undefined) return;
    const sessionId = contextMenu.sessionId;
    const session = sessions.find((candidate) => candidate.id === sessionId);
    setContextMenu(undefined);
    if (session === undefined) return;
    await openShareDialog(session);
  };

  const closeCurrentFromContextMenu = (): void => {
    if (contextMenu === undefined) return;
    const session = sessions.find((candidate) => candidate.id === contextMenu.sessionId);
    setContextMenu(undefined);
    if (session !== undefined) requestCloseConfirmation(session);
  };

  const closeRangeFromContextMenu = (direction: CloseRangeDirection): void => {
    if (contextMenu === undefined) return;
    const { sessionId } = contextMenu;
    setContextMenu(undefined);
    setConfirmCloseRange({ sessionId, direction });
  };

  return {
    activeSession,
    activeSessionId,
    busy,
    cancelCloseAllSessions,
    cancelCloseRangeSessions,
    cancelCloseSession,
    cancelRename,
    changeSplitRatio,
    closeAllFromPopover,
    closeAllSessions,
    closeCurrentFromContextMenu,
    closeNewSessionModal,
    closeRangeFromContextMenu,
    closeRangeSessions,
    closeSession,
    closeTransientOverlays,
    confirmClose,
    confirmCloseAll,
    confirmCloseRange,
    contextMenu,
    createSession,
    dismissContextMenu,
    dismissTransientPanels,
    environment,
    focusedPaneId: workspaceLayout.focusedPaneId,
    focusPane,
    isAllSessionsOpen,
    isNewSessionOpen,
    layout: workspaceLayout.layout,
    movePaneFocus,
    openCloseAllConfirmation,
    openNewSessionModal,
    openRenameFromContextMenu,
    openSessionMenu,
    renameState,
    requestCloseConfirmation,
    requestClosePane,
    requestRename,
    restartSession,
    selectSession,
    sessionSearch,
    sessions,
    setSessionSearch,
    shareFromContextMenu,
    splitFocusedPane,
    submitRename,
    toggleAllSessions,
    updateRenameValue,
  };
}
