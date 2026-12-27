import { z } from 'zod';

import type { ExternalCaller } from '@synapse-term/domain';
import {
  CommandExecutor,
  ExternalLeaseRegistry,
  ExternalTransactionLedger,
  type SessionActor,
} from '@synapse-term/terminal-service';

import { ApprovalQueue, type VisibleApprovalRequest } from './approval-queue.js';
import { ExternalToolPipeline } from './external-tool-pipeline.js';
import { SharingOutputHistory } from './sharing-output-history.js';
import {
  createMcpSettingsStore,
  DEFAULT_MCP_PORT,
  generateMcpToken,
  sanitizeMcpSettings,
  type McpSettings,
} from './mcp-settings.js';

export interface McpSessionSource {
  get(sessionId: string): SessionActor | undefined;
  titleOf(sessionId: string): string;
  onRemoved(listener: (sessionId: string) => void): () => void;
}

export interface EndpointLifecycle {
  start(port?: number): Promise<void>;
  stop(): Promise<void>;
  status?: McpRuntimeStatus;
}

export interface McpRuntimeStatus {
  running: boolean;
  port?: number | undefined;
  connectionString?: string | undefined;
}

export interface SharedMcpSession {
  id: string;
  title: string;
  sharedAt: string;
}

export interface McpExecutionEvent {
  sessionId: string;
  transactionId: string;
  command: string;
  source: string;
  phase: 'started' | 'finished';
  kind?: 'structured' | 'interactive' | undefined;
}

export interface McpControllerOptions {
  settingsStoreDirectory: string;
  sessions: McpSessionSource;
  approvalQueue?: ApprovalQueue | undefined;
  serverOverride?: EndpointLifecycle | undefined;
  initialSettings?: Partial<McpSettings> | undefined;
}

interface SharedSession {
  id: string;
  title: string;
  sharedAt: string;
  pipeline: ExternalToolPipeline;
  history: SharingOutputHistory;
  removeOutputListener: () => void;
  removeLifecycleListener: () => void;
}

const DEFAULT_CALLER_ID = 'mcp-client';
const MCP_CALLER_DISPLAY_NAME = 'MCP 外部客户端';

const settingsPatch = z
  .strictObject({
    enabled: z.boolean(),
    approvalMode: z.enum(['read_only', 'managed', 'full']),
    port: z.int().min(1).max(65535),
    token: z.string().trim().min(1).nullable(),
  })
  .partial();

export class McpController {
  readonly #store: ReturnType<typeof createMcpSettingsStore>;
  readonly #sessions: McpSessionSource;
  readonly #approvals: ApprovalQueue;
  #endpoint: EndpointLifecycle;
  readonly #shared = new Map<string, SharedSession>();
  readonly #pendingShares = new Map<string, Promise<SharedMcpSession[]>>();
  #settingsQueue = Promise.resolve();
  #modeChange = new AbortController();
  #endpointRunning = false;
  #settings: McpSettings = {
    enabled: false,
    approvalMode: 'read_only',
    port: DEFAULT_MCP_PORT,
  };
  #executionListener: ((event: McpExecutionEvent) => void) | undefined;

  constructor(options: McpControllerOptions) {
    this.#store = createMcpSettingsStore(options.settingsStoreDirectory);
    this.#sessions = options.sessions;
    this.#approvals = options.approvalQueue ?? new ApprovalQueue();
    this.#endpoint =
      options.serverOverride ??
      ({
        start: () => Promise.resolve(),
        stop: () => Promise.resolve(),
      } satisfies EndpointLifecycle);
    if (options.initialSettings !== undefined) {
      this.#settings = sanitizeMcpSettings({
        ...{ enabled: false, approvalMode: 'read_only', port: DEFAULT_MCP_PORT },
        ...options.initialSettings,
      });
    }
    this.#sessions.onRemoved((sessionId) => {
      void this.unshare(sessionId);
    });
  }

  setEndpoint(endpoint: EndpointLifecycle): void {
    const previous = this.#endpoint;
    this.#approvals.cancelAll();
    void this.unshareAll();
    void previous.stop().catch(() => undefined);
    this.#endpoint = endpoint;
    this.#endpointRunning = false;
  }

  async reload(): Promise<McpSettings> {
    const persisted = await this.#store.load();
    this.#settings =
      this.#settings.token === undefined && persisted.token === undefined
        ? persisted
        : sanitizeMcpSettings({
            ...persisted,
            ...(this.#settings.token === undefined ? {} : { token: this.#settings.token }),
          });
    await this.#reconcileEndpoint();
    return structuredClone(this.#settings);
  }

  async getSettings(): Promise<McpSettings> {
    return structuredClone(this.#settings);
  }

  getSettingsSnapshot(): McpSettings {
    return structuredClone(this.#settings);
  }

  getStatus(): McpRuntimeStatus {
    const endpointStatus = this.#endpoint.status;
    const running =
      this.#settings.enabled &&
      this.#settings.token !== undefined &&
      endpointStatus?.running === true;
    return { running, ...(running ? endpointStatus : {}) };
  }

  onExecution(listener: (event: McpExecutionEvent) => void): () => void {
    this.#executionListener = listener;
    return () => {
      if (this.#executionListener === listener) this.#executionListener = undefined;
    };
  }

  async updateSettings(input: unknown): Promise<McpSettings> {
    const patch = settingsPatch.parse(input);
    if (Object.values(patch).includes(undefined)) throw new Error('MCP 设置字段无效');
    const update = this.#settingsQueue.then(async () => {
      const previous = this.#settings;
      const next = sanitizeMcpSettings({ ...previous, ...patch });
      if (patch.enabled === true && !previous.token && patch.token === undefined) {
        next.token = generateMcpToken();
      }
      const endpointChanged =
        next.enabled !== previous.enabled ||
        next.token !== previous.token ||
        next.port !== previous.port;
      const modeChanged = next.approvalMode !== previous.approvalMode;
      if (endpointChanged || modeChanged) await this.#store.save(next);
      this.#settings = next;
      if (modeChanged) {
        this.#modeChange.abort();
        this.#modeChange = new AbortController();
      }
      if (endpointChanged || (next.enabled && next.token && !this.#endpointRunning)) {
        await this.#reconcileEndpoint();
      }
      return structuredClone(next);
    });
    this.#settingsQueue = update.then(
      () => undefined,
      () => undefined,
    );
    return update;
  }

  async regenerateToken(): Promise<McpSettings> {
    return this.updateSettings({ token: generateMcpToken() });
  }

  async revokeToken(): Promise<McpSettings> {
    this.#approvals.cancelAll();
    return this.updateSettings({ token: null });
  }

  async share(sessionId: string): Promise<SharedMcpSession[]> {
    const actor = this.#requireLiveSession(sessionId);
    if (this.#shared.has(sessionId)) return this.listShared();
    const pending = this.#pendingShares.get(sessionId);
    if (pending) return pending;
    const sharing: Promise<SharedMcpSession[]> = this.#subscribe(
      sessionId,
      actor,
      () => this.#pendingShares.get(sessionId) === sharing,
    );
    this.#pendingShares.set(sessionId, sharing);
    try {
      return await sharing;
    } finally {
      if (this.#pendingShares.get(sessionId) === sharing) this.#pendingShares.delete(sessionId);
    }
  }

  async #subscribe(
    sessionId: string,
    actor: SessionActor,
    current: () => boolean,
  ): Promise<SharedMcpSession[]> {
    const sharedAt = new Date().toISOString();
    const history = new SharingOutputHistory({
      sessionId,
      sharingId: `${sessionId}:${sharedAt}`,
    });
    const removeOutputListener = await actor.onPtyOutputAfterBoundary((event) => {
      history.append(event.historyData ?? event.data);
    });
    if (!current() || this.#sessions.get(sessionId) !== actor || actor.snapshot.pty !== 'running') {
      removeOutputListener();
      history.dispose();
      throw new Error('SESSION_EXPIRED: 会话已退出或共享已取消。');
    }
    // 活动事务账本是这个 Session 上「有外部事务」的唯一权威；在组合点显式创建并注入两侧。
    const ledger = new ExternalTransactionLedger();
    const executor = new CommandExecutor(actor, {
      completionDrainMs: 50,
      outputCursor: () => history.cursor,
      ledger,
    });
    const pipeline = new ExternalToolPipeline({
      actor,
      executor,
      history,
      ledger,
      leases: new ExternalLeaseRegistry(),
      requestApproval: (request, signal) => this.#requestApproval(request, signal),
    });
    const shared: SharedSession = {
      id: sessionId,
      title: this.#sessions.titleOf(sessionId),
      sharedAt,
      history,
      removeOutputListener,
      removeLifecycleListener: () => undefined,
      pipeline,
    };
    this.#shared.set(sessionId, shared);
    shared.removeLifecycleListener = actor.onEvent((event) => {
      if (event.type === 'pty_exit') void this.unshare(sessionId);
    });
    pipeline.onEvent((event) => {
      this.#executionListener?.({
        sessionId,
        transactionId: event.transaction.id,
        command: event.transaction.command,
        source: 'MCP 外部客户端',
        kind: event.transaction.kind,
        phase: event.type,
      });
    });
    return this.listShared();
  }

  async unshare(sessionId: string): Promise<SharedMcpSession[]> {
    this.#pendingShares.delete(sessionId);
    const shared = this.#shared.get(sessionId);
    const clearPromise = shared?.pipeline.clear() ?? Promise.resolve();
    shared?.removeLifecycleListener();
    shared?.removeOutputListener();
    shared?.history.dispose();
    this.#approvals.cancelSession(sessionId);
    this.#shared.delete(sessionId);
    await clearPromise;
    return this.listShared();
  }

  listShared(): SharedMcpSession[] {
    return [...this.#shared.values()].map(({ id, title, sharedAt }) => ({ id, title, sharedAt }));
  }

  getPendingApproval(): VisibleApprovalRequest | undefined {
    return this.#approvals.current;
  }

  decideApproval(id: string, decision: unknown): boolean {
    return this.#approvals.decide(id, decision);
  }

  async stop(): Promise<void> {
    await this.unshareAll();
    try {
      await this.updateSettings({ enabled: false });
    } finally {
      if (this.#endpointRunning) await this.#endpoint.stop();
      this.#endpointRunning = false;
    }
  }

  async unshareAll(): Promise<void> {
    this.#pendingShares.clear();
    await Promise.all([...this.#shared.keys()].map((id) => this.unshare(id)));
  }

  /** 连接关闭时清理该调用方的事务句柄、租约、输入去重记录与挂起审批。 */
  async releaseCaller(callerId: string): Promise<void> {
    this.#approvals.cancelCaller(callerId);
    await Promise.all(
      [...this.#shared.values()].map((shared) => shared.pipeline.releaseCaller(callerId)),
    );
  }

  async callTool(
    name: string,
    rawInput: Record<string, unknown>,
    callerId?: string,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const sessionId = typeof rawInput.sessionId === 'string' ? rawInput.sessionId : '';
    const shared = this.#shared.get(sessionId);
    if (shared === undefined) {
      if (name === 'synapse_status') {
        return { status: 'expired', guidance: '请在桌面端重新共享会话 ID。' };
      }
      throw new Error(`SESSION_EXPIRED: 会话不存在或未共享。请在桌面端重新复制并共享会话 ID。`);
    }
    const writing =
      name === 'synapse_execute' ||
      name === 'synapse_start_interactive' ||
      name === 'synapse_input';
    const context = this.#context(
      callerId,
      writing ? AbortSignal.any([this.#modeChange.signal, ...(signal ? [signal] : [])]) : signal,
    );
    switch (name) {
      case 'synapse_status': {
        const result = shared.pipeline.status();
        if (!result.ok || result.result.status === 'expired') {
          this.unshare(sessionId);
          if (!result.ok) throw new Error(`${result.error}: ${result.message}`);
        }
        return result.ok ? result.result : { status: 'expired', guidance: '请重新共享会话。' };
      }
      case 'synapse_observe':
        return unwrap(await shared.pipeline.observe(rawInput, context));
      case 'synapse_execute':
        return unwrap(
          await shared.pipeline.execute(
            rawInput as unknown as Parameters<ExternalToolPipeline['execute']>[0],
            context,
          ),
        );
      case 'synapse_start_interactive':
        return unwrap(
          await shared.pipeline.startInteractive(
            rawInput as unknown as Parameters<ExternalToolPipeline['startInteractive']>[0],
            context,
          ),
        );
      case 'synapse_input':
        return unwrap(
          await shared.pipeline.input(
            rawInput as unknown as Parameters<ExternalToolPipeline['input']>[0],
            context,
          ),
        );
      case 'synapse_finish_interactive':
        return unwrap(
          await shared.pipeline.finishInteractive(
            rawInput as unknown as Parameters<ExternalToolPipeline['finishInteractive']>[0],
            context,
          ),
        );
      case 'synapse_wait':
        return unwrap(await shared.pipeline.wait(rawInput as { transactionId: string }, context));
      case 'synapse_interrupt':
        return unwrap(
          await shared.pipeline.interrupt(rawInput as { transactionId: string }, context),
        );
      default:
        throw new Error('POLICY_DENIED: 请求的工具不存在。仅提供八个 synapse_* 工具。');
    }
  }

  #context(callerId?: string, signal?: AbortSignal) {
    const caller: ExternalCaller = {
      kind: 'mcp',
      id: callerId ?? DEFAULT_CALLER_ID,
      displayName: MCP_CALLER_DISPLAY_NAME,
    };
    return { caller, mode: this.#settings.approvalMode, signal };
  }

  #requireLiveSession(sessionId: string): SessionActor {
    const actor = this.#sessions.get(sessionId);
    if (actor?.snapshot.pty !== 'running') {
      throw new Error('SESSION_EXPIRED: 会话不存在或未运行，无法共享。');
    }
    return actor;
  }

  async #requestApproval(request: Omit<VisibleApprovalRequest, 'id'>, signal?: AbortSignal) {
    const resolution = await this.#approvals.request(
      {
        ...request,
        sessionAlias: this.#sessions.titleOf(request.sessionId),
      },
      signal,
    );
    if (resolution.reason === 'timeout') {
      throw new Error('APPROVAL_TIMEOUT: 审批卡片已超时拒绝。可重新发起调用。');
    }
    if (resolution.reason === 'cancelled') {
      if (signal?.aborted) throw new Error('APPROVAL_DENIED: 请求已取消，未写入用户命令。');
      throw new Error('SESSION_EXPIRED: MCP 服务已关闭或 token 已吊销，审批已取消。');
    }
    return resolution.decision;
  }

  async #reconcileEndpoint(): Promise<void> {
    if (this.#settings.enabled && this.#settings.token !== undefined) {
      await this.unshareAll();
      if (this.#endpointRunning) {
        this.#endpointRunning = false;
        await this.#endpoint.stop().catch(() => undefined);
      }
      await this.#endpoint.start(this.#settings.port);
      this.#endpointRunning = true;
      return;
    }
    this.#approvals.cancelAll();
    await this.unshareAll();
    if (!this.#endpointRunning) return;
    this.#endpointRunning = false;
    await this.#endpoint.stop().catch(() => undefined);
  }
}

function unwrap(
  result: { ok: true; result: unknown } | { ok: false; error: string; message: string },
): unknown {
  if (result.ok) return result.result;
  throw new Error(`${result.error}: ${result.message}`);
}
