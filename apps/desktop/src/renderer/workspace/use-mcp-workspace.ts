import { useCallback, useEffect, useRef, useState } from 'react';

import type {
  DesktopApi,
  McpApprovalDecision,
  McpApprovalRequest,
  McpExecutionEvent,
  SharedMcpSession,
  SessionSummary,
} from '../../preload/preload-api.js';
import { errorMessageZh } from '../i18n/zh-cn.js';
import { clearApprovalIfCurrent } from '../mcp/approval-handoff.js';
import type { ShareDialogState } from './types.js';

export interface WorkspaceExecution extends McpExecutionEvent {
  interrupt: () => Promise<void>;
  interruptError: string | undefined;
  interruptPending: boolean;
}

export interface McpWorkspace {
  approvalRequest: McpApprovalRequest | undefined;
  decideApproval: (decision: McpApprovalDecision) => Promise<void>;
  dismissError: () => void;
  dismissShareDialog: () => void;
  executions: Map<string, WorkspaceExecution>;
  loadPendingApproval: () => void;
  openShareDialog: (session: SessionSummary) => Promise<void>;
  pruneSharedSessions: (closedIds: readonly string[]) => void;
  refreshSharedSessions: () => Promise<void>;
  removeSharedSession: (sessionId: string) => void;
  replaceSharedSessions: (shared: readonly SharedMcpSession[]) => void;
  reportError: (message: string) => void;
  runtimeError: string | undefined;
  shareDialog: ShareDialogState | undefined;
  sharedSessionIds: Set<string>;
  unshareSessionById: (sessionId: string) => Promise<void>;
}

/**
 * MCP 工作区：共享集合、待审批请求、外部执行状态与 Sharing 对话框。
 * 审批订阅顺序保持原实现：先 onApprovalClosed，再 onApproval，最后 onExecution。
 */
export function useMcpWorkspace(api: DesktopApi, requestTerminalFocus: () => void): McpWorkspace {
  const [approvalRequest, setApprovalRequest] = useState<McpApprovalRequest | undefined>();
  const [executions, setExecutions] = useState(new Map<string, WorkspaceExecution>());
  const [sharedSessionIds, setSharedSessionIds] = useState<Set<string>>(() => new Set());
  const [shareDialog, setShareDialog] = useState<ShareDialogState | undefined>();
  // 从发起共享到窗口关闭，只有当前请求可以展示 Share Text。
  const shareTarget = useRef<{ id: string } | undefined>(undefined);
  const sharingRevision = useRef(0);
  const [runtimeError, setRuntimeError] = useState<string>();

  const refreshSharedSessions = useCallback(async (): Promise<void> => {
    const revision = ++sharingRevision.current;
    try {
      const shared = await api.mcp.listSharedSessions();
      if (revision !== sharingRevision.current) return;
      setSharedSessionIds(new Set(shared.map((item) => item.id)));
    } catch {
      // Non-fatal in mock/startup races.
    }
  }, [api]);

  const loadPendingApproval = useCallback((): void => {
    void api.mcp
      .getPendingApproval()
      .then((pending) => {
        if (pending !== undefined) setApprovalRequest((current) => current ?? pending);
      })
      .catch(() => undefined);
  }, [api]);

  useEffect(
    () =>
      api.mcp.onApprovalClosed(({ id }) => {
        setApprovalRequest((current) => clearApprovalIfCurrent(current, id));
      }),
    [api],
  );

  useEffect(
    () =>
      api.mcp.onApproval((request) => {
        setApprovalRequest(request);
      }),
    [api],
  );

  useEffect(() => {
    // 窗格换绑时保留原执行的中断状态，重绘前的连续点击也只接受一次。
    const active = new Map<string, WorkspaceExecution>();
    function update(execution: WorkspaceExecution) {
      active.set(execution.sessionId, execution);
      setExecutions(new Map(active));
    }

    async function interrupt({ sessionId, transactionId }: McpExecutionEvent) {
      const current = active.get(sessionId);
      if (current?.transactionId !== transactionId || current.interruptPending) return;
      const pending = { ...current, interruptPending: true, interruptError: undefined };
      update(pending);
      let interruptError: string | undefined;
      try {
        await api.terminal.write(sessionId, '\x03');
      } catch (error) {
        interruptError = errorMessageZh(error);
      }
      if (active.get(sessionId) === pending) update({ ...current, interruptError });
    }

    const unsubscribe = api.mcp.onExecution((event) => {
      const current = active.get(event.sessionId);
      if (event.phase === 'finished') {
        if (current?.transactionId !== event.transactionId) return;
        active.delete(event.sessionId);
        setExecutions(new Map(active));
      } else if (current?.transactionId !== event.transactionId) {
        update({
          ...event,
          interrupt: () => interrupt(event),
          interruptError: undefined,
          interruptPending: false,
        });
      }
    });
    return () => {
      unsubscribe();
      active.clear();
    };
  }, [api]);

  const reportError = useCallback((message: string): void => {
    setRuntimeError(message);
  }, []);

  const dismissError = useCallback((): void => {
    setRuntimeError(undefined);
    if (!shareDialog) requestTerminalFocus();
  }, [requestTerminalFocus, shareDialog]);

  const dismissShareDialog = useCallback((): void => {
    shareTarget.current = undefined;
    setShareDialog(undefined);
  }, []);

  const replaceSharedSessions = useCallback(
    (shared: readonly SharedMcpSession[]): void => {
      sharingRevision.current++;
      const ids = new Set(shared.map((item) => item.id));
      setSharedSessionIds(ids);
      if (shareTarget.current && !ids.has(shareTarget.current.id)) dismissShareDialog();
    },
    [dismissShareDialog],
  );

  const pruneSharedSessions = useCallback(
    (closedIds: readonly string[]): void => {
      sharingRevision.current++;
      if (shareTarget.current && closedIds.includes(shareTarget.current.id)) {
        dismissShareDialog();
        if (
          document.activeElement === document.body ||
          document.activeElement?.closest('.share-dialog-card')
        ) {
          requestTerminalFocus();
        }
      }
      setSharedSessionIds((current) => {
        let changed = false;
        const next = new Set(current);
        for (const sessionId of closedIds) {
          if (next.delete(sessionId)) changed = true;
        }
        return changed ? next : current;
      });
    },
    [dismissShareDialog, requestTerminalFocus],
  );

  const removeSharedSession = useCallback(
    (sessionId: string): void => {
      pruneSharedSessions([sessionId]);
    },
    [pruneSharedSessions],
  );

  const unshareSessionById = async (sessionId: string): Promise<void> => {
    const source = document.activeElement?.closest('[role="menu"], [role="dialog"]');
    try {
      const shared = await api.mcp.unshareSession(sessionId);
      replaceSharedSessions(shared);
      // 等待期间用户可能已转到另一个控件。
      if (document.activeElement === document.body || source?.contains(document.activeElement)) {
        requestTerminalFocus();
      }
    } catch (error) {
      setRuntimeError(errorMessageZh(error));
    }
  };

  const openShareDialog = useCallback(
    async (session: SessionSummary): Promise<void> => {
      const target = { id: session.id };
      shareTarget.current = target;
      try {
        const shared = await api.mcp.shareSession(session.id);
        // 迟到的成功应答只触发对账，旧快照不能覆盖后续的共享或取消。
        if (shareTarget.current !== target) return refreshSharedSessions();
        replaceSharedSessions(shared);
        const mcpStatus = await api.mcp.getStatus();
        if (shareTarget.current !== target) return;
        setShareDialog({
          sessionId: session.id,
          terminalType: session.terminalType,
          title: session.title,
          mcpStatus,
        });
      } catch (error) {
        if (shareTarget.current !== target) return;
        shareTarget.current = undefined;
        setRuntimeError(errorMessageZh(error));
      }
    },
    [api, refreshSharedSessions, replaceSharedSessions],
  );

  const decideApproval = async (decision: McpApprovalDecision): Promise<void> => {
    const request = approvalRequest;
    if (request === undefined) return;
    await api.mcp.decideApproval(request.id, decision);
    setApprovalRequest((current) => clearApprovalIfCurrent(current, request.id));
    requestTerminalFocus();
  };

  return {
    approvalRequest,
    decideApproval,
    dismissError,
    dismissShareDialog,
    executions,
    loadPendingApproval,
    openShareDialog,
    pruneSharedSessions,
    refreshSharedSessions,
    removeSharedSession,
    replaceSharedSessions,
    reportError,
    runtimeError,
    shareDialog,
    sharedSessionIds,
    unshareSessionById,
  };
}
