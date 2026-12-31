import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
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
import { dispatchTerminalOutput } from '../terminal/terminal-workspace.js';
import type { PaneFocusDirection } from './layout/pane-focus.js';
import { canSplitPane } from './layout/pane-geometry.js';
import type { LayoutNode, PaneDirection, SplitPath } from './layout/pane-tree.js';
import type {
  CloseRangeDirection,
  CloseRangeState,
  ContextMenuState,
  RenameState,
} from './types.js';
import { useSessionActivity } from './use-session-activity.js';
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

type BatchScope = { kind: 'all' } | { kind: 'selected' } | ({ kind: 'range' } & CloseRangeState);

export interface BatchConfirmation {
  scope: BatchScope;
  targets: readonly SessionSummary[];
  includesAll: boolean;
}

interface PendingBatch {
  ids: ReadonlySet<string>;
  scope: BatchScope;
}

function describeBatch(
  { ids, scope }: PendingBatch,
  sessions: readonly SessionSummary[],
): BatchConfirmation {
  const targets = sessions.filter((session) => ids.has(session.id));
  return { scope, targets, includesAll: targets.length === sessions.length };
}

export interface SessionWorkspace {
  activeSession: SessionSummary | undefined;
  activeSessionId: string;
  batchConfirmation: BatchConfirmation | undefined;
  busy: boolean;
  cancelCloseBatch: () => void;
  cancelCloseSession: () => void;
  cancelRename: () => void;
  changeSplitRatio: (path: SplitPath, ratio: number) => void;
  closeAllFromPopover: () => void;
  submitCloseBatch: () => Promise<void>;
  closeNewSessionModal: () => void;
  closeSession: (sessionId: string) => Promise<void>;
  closeTransientOverlays: () => void;
  confirmClose: SessionSummary | undefined;
  closingPane: boolean;
  contextMenu: ContextMenuState | undefined;
  createSession: (
    title: string,
    shellKind: SessionEnvironment['shells'][number]['kind'],
  ) => Promise<void>;
  dismissContextMenu: () => void;
  dismissTransientPanels: () => void;
  environment: SessionEnvironment;
  shellDetection: 'loading' | 'ready' | 'error';
  retryShellDetection: () => void;
  preferredShellKind: SessionEnvironment['shells'][number]['kind'] | undefined;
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
  requestCloseSelected: (ids: readonly string[]) => void;
  requestRename: (session: SessionSummary) => void;
  restartingSessionId: string | undefined;
  restartSession: (session: SessionSummary) => Promise<void>;
  selectSession: (sessionId: string, options?: { focusTerminal?: boolean }) => void;
  sessionSearch: string;
  sessions: SessionSummary[];
  unseenSessionIds: ReadonlySet<string>;
  setSessionSearch: (query: string) => void;
  shareFromContextMenu: () => Promise<void>;
  showSessionAlongside: (sessionId: string, direction: PaneDirection) => void;
  splitFocusedPane: (direction: PaneDirection) => Promise<void>;
  submitRename: () => Promise<void>;
  toggleAllSessions: () => void;
  updateRenameValue: (value: string) => void;
  closeCurrentFromContextMenu: () => void;
  closeRangeFromContextMenu: (direction: CloseRangeDirection) => void;
}

/**
 * Session 工作区：列表、活动 Session、环境、输出历史与创建/关闭/重启/重命名。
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
  const [sessionEntries, setSessions] = useState<SessionSummary[]>([]);
  // 重启通知只有新 ID。响应确认替换关系前，保留已有标签的实时状态，暂不展示未匹配的新项。
  const [pendingRestart, setPendingRestart] = useState<{
    targetId: string;
    knownIds: ReadonlySet<string>;
  }>();
  const sessions = useMemo(
    () =>
      pendingRestart === undefined
        ? sessionEntries
        : sessionEntries.filter((item) => pendingRestart.knownIds.has(item.id)),
    [pendingRestart, sessionEntries],
  );
  // 显式关闭的 ID 在本窗口生命周期内不再接受状态事件新增，拦截迟到退出造成的死终端。
  const closedSessionIds = useRef(new Set<string>());
  const [environment, setEnvironment] = useState<SessionEnvironment>({ home: '', shells: [] });
  const [isNewSessionOpen, setIsNewSessionOpen] = useState(false);
  const [preferredShellKind, setPreferredShellKind] =
    useState<SessionWorkspace['preferredShellKind']>();
  const [shellDetection, setShellDetection] =
    useState<SessionWorkspace['shellDetection']>('loading');
  const [isAllSessionsOpen, setIsAllSessionsOpen] = useState(false);
  const [sessionSearch, setSessionSearch] = useState('');
  const [renameState, setRenameState] = useState<RenameState | undefined>();
  const [contextMenu, setContextMenu] = useState<ContextMenuState | undefined>();
  const [confirmClose, setConfirmClose] = useState<SessionSummary | undefined>();
  const [batch, setBatch] = useState<PendingBatch>();
  const batchConfirmation = batch && describeBatch(batch, sessions);
  const [busy, setBusy] = useState(false);
  const workspaceLayout = useWorkspaceLayout();
  const activeSession = sessions.find((session) => session.id === workspaceLayout.focusedSessionId);
  const { markSessionOutput, unseenSessionIds } = useSessionActivity(
    sessions,
    workspaceLayout.leaves,
  );
  const [closingPaneId, setClosingPaneId] = useState<string>();
  const keepLayoutEmpty = useRef(false);

  const closeTransientOverlays = useCallback((): void => {
    setIsAllSessionsOpen(false);
    setContextMenu(undefined);
  }, []);

  const selectSession = useCallback(
    (sessionId: string, options?: { focusTerminal?: boolean }): void => {
      closeTransientOverlays();
      const paneId = workspaceLayout.focusSessionPane(sessionId);
      if (paneId === undefined) {
        workspaceLayout.bindSessionToPane(workspaceLayout.focusedPaneId, sessionId);
      }
      if (options?.focusTerminal !== false) requestTerminalFocus();
    },
    [closeTransientOverlays, requestTerminalFocus, workspaceLayout],
  );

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

  const shellDetectionRequest = useRef(0);
  const retryShellDetection = useCallback((): void => {
    const request = ++shellDetectionRequest.current;
    setShellDetection('loading');
    void api.sessions.environment().then(
      (next) => {
        if (request !== shellDetectionRequest.current) return;
        setEnvironment(next);
        setShellDetection('ready');
      },
      () => {
        if (request !== shellDetectionRequest.current) return;
        setEnvironment({ home: '', shells: [] });
        setShellDetection('error');
      },
    );
  }, [api]);

  useEffect(() => {
    void refreshSessions();
    void refreshSharedSessions();
    retryShellDetection();
    loadPendingApproval();
  }, [loadPendingApproval, refreshSessions, refreshSharedSessions, retryShellDetection]);

  useEffect(
    () =>
      api.sessions.onChanged((session) => {
        if (closedSessionIds.current.has(session.id)) return;
        setSessions((current) => {
          const index = current.findIndex((item) => item.id === session.id);
          if (index < 0) return [...current, session];
          const next = [...current];
          next[index] = session;
          return next;
        });
        if (!isInteractiveSession(session)) removeSharedSession(session.id);
      }),
    [api, removeSharedSession],
  );

  // 清理已关闭 Session 的绑定，保证窗格不显示不存在的 Session。
  useEffect(() => {
    workspaceLayout.retainSessions(new Set(sessions.map((session) => session.id)));
  }, [sessions, workspaceLayout.retainSessions]);

  // 关闭窗格留下的空布局要等用户选择，隐藏会话的状态变化不能触发初选。
  useEffect(() => {
    if (sessions.length === 0 || workspaceLayout.hasBoundSession) {
      keepLayoutEmpty.current = false;
      return;
    }
    if (keepLayoutEmpty.current) return;
    const initialSessionId = chooseInitialSessionId(sessions);
    if (initialSessionId === '') return;
    workspaceLayout.bindSessionToPane(workspaceLayout.focusedPaneId, initialSessionId);
  }, [
    sessions,
    workspaceLayout.bindSessionToPane,
    workspaceLayout.focusedPaneId,
    workspaceLayout.hasBoundSession,
  ]);

  // 所有 Session 关闭后回到单窗格空状态，不保留多余空窗格。
  useEffect(() => {
    workspaceLayout.resetIfEmpty(sessions.length > 0);
  }, [sessions.length, workspaceLayout.layout, workspaceLayout.resetIfEmpty]);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu || !contextMenu) return;
    const positionMenu = (): void => {
      menu.style.left = `${Math.max(8, Math.min(contextMenu.x, window.innerWidth - menu.offsetWidth - 8))}px`;
      menu.style.top = `${Math.max(8, Math.min(contextMenu.y, window.innerHeight - menu.offsetHeight - 8))}px`;
    };
    positionMenu();
    menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    window.addEventListener('resize', positionMenu);
    return () => window.removeEventListener('resize', positionMenu);
  }, [contextMenu, menuRef]);

  useEffect(
    () =>
      api.terminal.onOutput((event) => {
        dispatchTerminalOutput(outputHistoryRef, event);
        markSessionOutput(event.sessionId);
      }),
    [api, markSessionOutput, outputHistoryRef],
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
    retryShellDetection();
  }, [closeTransientOverlays, retryShellDetection]);

  const requestCloseConfirmation = useCallback(
    (session: SessionSummary): void => {
      setClosingPaneId(undefined);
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
      setClosingPaneId(paneId);
      closeTransientOverlays();
      setConfirmClose(session);
    },
    [closeTransientOverlays, requestTerminalFocus, sessions, workspaceLayout],
  );

  const requestRename = (session: SessionSummary): void => {
    closeTransientOverlays();
    setRenameState({ sessionId: session.id, value: session.title });
  };

  const toggleAllSessions = useCallback((): void => {
    setContextMenu(undefined);
    setSessionSearch('');
    setIsAllSessionsOpen((open) => !open);
  }, []);

  const openCloseAllConfirmation = useCallback((): void => {
    closeTransientOverlays();
    if (sessions.length === 0) return;
    setBatch({ ids: new Set(sessions.map((item) => item.id)), scope: { kind: 'all' } });
  }, [closeTransientOverlays, sessions]);

  const requestCloseSelected = (ids: readonly string[]): void => {
    if (ids.length === 0) return;
    closeTransientOverlays();
    setBatch({ ids: new Set(ids), scope: { kind: 'selected' } });
  };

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
    setClosingPaneId(undefined);
    setConfirmClose(undefined);
    requestTerminalFocus();
  }, [requestTerminalFocus]);

  const cancelCloseBatch = useCallback((): void => {
    setBatch(undefined);
    if (batch?.scope.kind !== 'selected') requestTerminalFocus();
  }, [batch, requestTerminalFocus]);

  const upsertSession = useCallback((session: SessionSummary): void => {
    // 并行手动新建或拆分已经有自己的响应，无须等待重启。
    setPendingRestart(
      (current) =>
        current && {
          ...current,
          knownIds: new Set(current.knownIds).add(session.id),
        },
    );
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
      setPreferredShellKind(shellKind);
      upsertSession(created);
      workspaceLayout.bindSessionToPane(workspaceLayout.focusedPaneId, created.id);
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
      if (!canSplitPane(workspaceLayout.focusedPaneId, direction)) {
        reportError('窗格空间不足，请先扩大窗口或调整分隔条。');
        return;
      }
      const matched = environment.shells.find(
        (shell) => shell.available && shell.label === source.terminalType,
      );
      if (matched === undefined || !environment.home) {
        reportError(`未找到可用的 ${source.terminalType}，无法拆分窗格。`);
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

  const showSessionAlongside = useCallback(
    (sessionId: string, direction: PaneDirection): void => {
      closeTransientOverlays();
      if (!sessions.some((session) => session.id === sessionId)) return;
      if (!workspaceLayout.showSessionAlongside(sessionId, direction)) {
        reportError('窗格空间不足，请先扩大窗口或调整分隔条。');
        return;
      }
      requestTerminalFocus();
    },
    [closeTransientOverlays, reportError, requestTerminalFocus, sessions, workspaceLayout],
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
      setPendingRestart({
        targetId: session.id,
        knownIds: new Set(sessions.map((item) => item.id)),
      });
      try {
        const remaining = sessions.filter((candidate) => candidate.id !== session.id);
        const launch = buildSessionLaunch(session.title, environment.home, matched, remaining);
        const created = await api.sessions.restart(session.id, launch);
        outputHistoryRef.current.delete(session.id);
        removeSharedSession(session.id);
        setSessions((current) => {
          // 状态可能比重启响应先到，以最新状态替换原位置，不重复追加新 ID。
          const replacement = current.find((item) => item.id === created.id) ?? created;
          const next = current.filter((item) => item.id !== replacement.id);
          const index = next.findIndex((item) => item.id === session.id);
          if (index === -1) return current;
          next[index] = replacement;
          return next;
        });
        workspaceLayout.replaceSessionBinding(session.id, created.id);
        requestTerminalFocus();
      } catch (error) {
        reportError(errorMessageZh(error));
      } finally {
        setPendingRestart(undefined);
      }
    },
    [
      api,
      environment,
      outputHistoryRef,
      removeSharedSession,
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

  const applyClosedSessions = useCallback(
    (closedIds: readonly string[]): void => {
      if (closedIds.length === 0) return;
      const closedSet = new Set(closedIds);
      for (const sessionId of closedIds) {
        closedSessionIds.current.add(sessionId);
        outputHistoryRef.current.delete(sessionId);
      }
      setSessions((current) => current.filter((session) => !closedSet.has(session.id)));
      pruneSharedSessions(closedIds);
      requestTerminalFocus();
    },
    [outputHistoryRef, pruneSharedSessions, requestTerminalFocus],
  );

  const reportCloseFailures = useCallback(
    (failures: readonly SessionCloseFailure[], closedCount?: number): void => {
      if (failures.length === 0) return;
      void refreshSharedSessions();
      const titleOf = (id: string) => sessions.find((session) => session.id === id)?.title;
      if (closedCount === undefined) {
        reportError(closeFailureMessageZh(failures, titleOf));
        return;
      }
      const details = failures.map(
        ({ sessionId, reason }) =>
          `「${titleOf(sessionId)}」 ${sessionId} · ${errorMessageZh(reason)}`,
      );
      reportError(
        `已关闭 ${closedCount} 个，未完成 ${failures.length} 个。\n${details.join('\n')}`,
      );
    },
    [refreshSharedSessions, reportError, sessions],
  );

  const closeSession = useCallback(
    async (sessionId: string): Promise<void> => {
      try {
        const result = await settleSessionClosures([sessionId], (id) => api.sessions.close(id));
        if (result.failures.length > 0) {
          reportCloseFailures(result.failures);
          return;
        }
        applyClosedSessions(result.closedIds);
        if (closingPaneId !== undefined && confirmClose?.id === sessionId) {
          keepLayoutEmpty.current = true;
          workspaceLayout.removePane(closingPaneId);
        } else {
          workspaceLayout.unbindSession(sessionId);
        }
      } catch (error) {
        void refreshSharedSessions();
        reportError(errorMessageZh(error));
      } finally {
        setClosingPaneId(undefined);
        setConfirmClose(undefined);
      }
    },
    [
      api,
      applyClosedSessions,
      closingPaneId,
      confirmClose,
      refreshSharedSessions,
      reportCloseFailures,
      reportError,
      workspaceLayout,
    ],
  );

  const submitCloseBatch = async (): Promise<void> => {
    if (!batchConfirmation || batchConfirmation.targets.length === 0) return;
    try {
      const { closedIds, failures } = await settleSessionClosures(
        batchConfirmation.targets.map((session) => session.id),
        async (sessionId) => {
          const closed = await api.sessions.close(sessionId);
          applyClosedSessions([sessionId]);
          return closed;
        },
      );
      reportCloseFailures(failures, closedIds.length);
    } finally {
      setBatch(undefined);
    }
  };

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
    const index = sessions.findIndex((session) => session.id === sessionId);
    if (index < 0) return;
    const targets = direction === 'left' ? sessions.slice(0, index) : sessions.slice(index + 1);
    if (targets.length === 0) return;
    setBatch({
      ids: new Set(targets.map((item) => item.id)),
      scope: { kind: 'range', sessionId, direction },
    });
  };

  return {
    activeSession,
    activeSessionId: activeSession?.id ?? '',
    batchConfirmation,
    busy: busy || pendingRestart !== undefined,
    cancelCloseBatch,
    cancelCloseSession,
    cancelRename,
    changeSplitRatio,
    closeAllFromPopover: openCloseAllConfirmation,
    submitCloseBatch,
    closeCurrentFromContextMenu,
    closeNewSessionModal,
    closeRangeFromContextMenu,
    closeSession,
    closeTransientOverlays,
    closingPane: closingPaneId !== undefined,
    confirmClose,
    contextMenu,
    createSession,
    dismissContextMenu,
    dismissTransientPanels,
    environment,
    shellDetection,
    retryShellDetection,
    preferredShellKind,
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
    requestCloseSelected,
    requestRename,
    restartingSessionId: pendingRestart?.targetId,
    restartSession,
    selectSession,
    sessionSearch,
    sessions,
    unseenSessionIds,
    setSessionSearch,
    shareFromContextMenu,
    showSessionAlongside,
    splitFocusedPane,
    submitRename,
    toggleAllSessions,
    updateRenameValue,
  };
}
