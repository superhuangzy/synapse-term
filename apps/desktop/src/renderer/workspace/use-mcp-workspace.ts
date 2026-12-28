import { useCallback, useEffect, useState } from 'react';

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

export interface McpWorkspace {
  approvalRequest: McpApprovalRequest | undefined;
  decideApproval: (decision: McpApprovalDecision) => Promise<void>;
  dismissError: () => void;
  dismissShareDialog: () => void;
  executions: Map<string, McpExecutionEvent>;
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
  const [executions, setExecutions] = useState(new Map<string, McpExecutionEvent>());
  const [sharedSessionIds, setSharedSessionIds] = useState<Set<string>>(() => new Set());
  const [shareDialog, setShareDialog] = useState<ShareDialogState | undefined>();
  const [runtimeError, setRuntimeError] = useState<string>();

  const refreshSharedSessions = useCallback(async (): Promise<void> => {
    try {
      const shared = await api.mcp.listSharedSessions();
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

  useEffect(
    () =>
      api.mcp.onExecution((event) => {
        setExecutions((current) => {
          if (
            event.phase === 'finished' &&
            current.get(event.sessionId)?.transactionId !== event.transactionId
          )
            return current;
          const next = new Map(current);
          if (event.phase === 'finished') next.delete(event.sessionId);
          else next.set(event.sessionId, event);
          return next;
        });
      }),
    [api],
  );

  const reportError = useCallback((message: string): void => {
    setRuntimeError(message);
  }, []);

  const dismissError = useCallback((): void => {
    setRuntimeError(undefined);
    if (!shareDialog) requestTerminalFocus();
  }, [requestTerminalFocus, shareDialog]);

  const replaceSharedSessions = useCallback((shared: readonly SharedMcpSession[]): void => {
    setSharedSessionIds(new Set(shared.map((item) => item.id)));
  }, []);

  const pruneSharedSessions = useCallback((closedIds: readonly string[]): void => {
    setSharedSessionIds((current) => {
      let changed = false;
      const next = new Set(current);
      for (const sessionId of closedIds) {
        if (next.delete(sessionId)) changed = true;
      }
      return changed ? next : current;
    });
  }, []);

  const removeSharedSession = useCallback((sessionId: string): void => {
    setSharedSessionIds((current) => {
      if (!current.has(sessionId)) return current;
      const next = new Set(current);
      next.delete(sessionId);
      return next;
    });
  }, []);

  const dismissShareDialog = useCallback((): void => {
    setShareDialog(undefined);
  }, []);

  const unshareSessionById = async (sessionId: string): Promise<void> => {
    const source = document.activeElement?.closest('[role="menu"], [role="dialog"]');
    try {
      const shared = await api.mcp.unshareSession(sessionId);
      setSharedSessionIds(new Set(shared.map((item) => item.id)));
      setShareDialog((current) => (current?.sessionId === sessionId ? undefined : current));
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
      try {
        const shared = await api.mcp.shareSession(session.id);
        setSharedSessionIds(new Set(shared.map((item) => item.id)));
        const mcpStatus = await api.mcp.getStatus();
        setShareDialog({
          sessionId: session.id,
          terminalType: session.terminalType,
          title: session.title,
          mcpStatus,
        });
      } catch (error) {
        setRuntimeError(errorMessageZh(error));
      }
    },
    [api],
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
