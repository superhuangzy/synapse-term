import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';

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
import { prototypeTerminalMetrics } from '../terminal/prototype-terminal.js';
import type {
  CloseRangeDirection,
  CloseRangeState,
  ContextMenuState,
  RenameState,
} from './types.js';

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
  fontSize: number;
  isAllSessionsOpen: boolean;
  isNewSessionOpen: boolean;
  openCloseAllConfirmation: () => void;
  openNewSessionModal: () => void;
  openRenameFromContextMenu: () => void;
  openSessionMenu: (sessionId: string, x: number, y: number) => void;
  renameState: RenameState | undefined;
  requestCloseConfirmation: (session: SessionSummary) => void;
  requestRename: (session: SessionSummary) => void;
  restartSession: (session: SessionSummary) => Promise<void>;
  selectSession: (sessionId: string, options?: { focusTerminal?: boolean }) => void;
  sessionSearch: string;
  sessions: SessionSummary[];
  setConfirmClose: Dispatch<SetStateAction<SessionSummary | undefined>>;
  setFontSize: Dispatch<SetStateAction<number>>;
  setSessionSearch: (query: string) => void;
  shareFromContextMenu: () => Promise<void>;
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
  const [fontSize, setFontSize] = useState<number>(prototypeTerminalMetrics.fontSize);
  const [renameState, setRenameState] = useState<RenameState | undefined>();
  const [contextMenu, setContextMenu] = useState<ContextMenuState | undefined>();
  const [confirmClose, setConfirmClose] = useState<SessionSummary | undefined>();
  const [confirmCloseAll, setConfirmCloseAll] = useState(false);
  const [confirmCloseRange, setConfirmCloseRange] = useState<CloseRangeState | undefined>();
  const [busy, setBusy] = useState(false);

  const selectSession = useCallback(
    (sessionId: string, options?: { focusTerminal?: boolean }): void => {
      setActiveSessionId(sessionId);
      if (options?.focusTerminal !== false) requestTerminalFocus();
    },
    [requestTerminalFocus],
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

  useEffect(() => {
    if (sessions.some((session) => session.id === activeSessionId)) return;
    setActiveSessionId(chooseInitialSessionId(sessions, activeSessionId));
  }, [sessions, activeSessionId]);

  const activeSession = sessions.find((session) => session.id === activeSessionId) ?? sessions[0];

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
      closeTransientOverlays();
      setConfirmClose(session);
    },
    [closeTransientOverlays],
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
      setActiveSessionId(created.id);
      setIsNewSessionOpen(false);
      requestTerminalFocus();
    },
    [api, environment, requestTerminalFocus, sessions],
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
        setActiveSessionId(created.id);
        requestTerminalFocus();
      } catch (error) {
        reportError(errorMessageZh(error));
      } finally {
        setBusy(false);
      }
    },
    [api, environment, outputHistoryRef, reportError, requestTerminalFocus, sessions],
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
      try {
        const closed = await api.sessions.close(sessionId);
        if (!closed) return;
        outputHistoryRef.current.delete(sessionId);
        setSessions((current) => current.filter((session) => session.id !== sessionId));
        removeSharedSession(sessionId);
        if (activeSessionId === sessionId) setActiveSessionId('');
      } catch (error) {
        reportError(errorMessageZh(error));
      }
    },
    [activeSessionId, api, outputHistoryRef, removeSharedSession, reportError],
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
    if (session !== undefined) setConfirmClose(session);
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
    fontSize,
    isAllSessionsOpen,
    isNewSessionOpen,
    openCloseAllConfirmation,
    openNewSessionModal,
    openRenameFromContextMenu,
    openSessionMenu,
    renameState,
    requestCloseConfirmation,
    requestRename,
    restartSession,
    selectSession,
    sessionSearch,
    sessions,
    setConfirmClose,
    setFontSize,
    setSessionSearch,
    shareFromContextMenu,
    submitRename,
    toggleAllSessions,
    updateRenameValue,
  };
}
