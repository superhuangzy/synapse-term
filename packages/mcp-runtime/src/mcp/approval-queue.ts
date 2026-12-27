import type { CommandRisk, InputGrantMode, InputKey } from '@synapse-term/domain';

import type { RiskReason } from './risk-reasons.js';

export interface ApprovalInputLimits {
  maxCalls: number;
  maxBytes: number;
  idleTimeoutMs: number;
}

export interface ApprovalRequest {
  sessionId: string;
  /** 触发审批的 MCP 连接身份；连接关闭时据此取消其挂起审批。 */
  callerId?: string | undefined;
  /** 目标 Session 的可读别名；系统通知只允许使用该白名单字段。 */
  sessionAlias?: string | undefined;
  command: string;
  risk: CommandRisk;
  /** 卡片按 code 查本地文案；英文散文只在对外证据边界渲染。 */
  reasons: readonly RiskReason[];
  kind?: 'structured' | 'interactive' | 'free_input' | undefined;
  inputGrantMode?: InputGrantMode | undefined;
  inputLimits?: ApprovalInputLimits | undefined;
  text?: string | undefined;
  keys?: readonly InputKey[] | undefined;
}

export type ApprovalDecision = 'allow_once' | 'allow_session' | 'denied';
export type ApprovalDenialReason = 'user' | 'timeout' | 'cancelled';

export interface VisibleApprovalRequest extends ApprovalRequest {
  id: string;
  expiresAt?: number | undefined;
  pendingCount?: number | undefined;
}

export interface ApprovalResolution {
  decision: ApprovalDecision;
  reason: 'user' | ApprovalDenialReason;
}

export interface ApprovalQueueOptions {
  timeoutMs?: number;
  idFactory?: () => string;
}

interface PendingItem extends VisibleApprovalRequest {
  resolve: (resolution: ApprovalResolution) => void;
  timer?: NodeJS.Timeout | undefined;
  expiresAt?: number | undefined;
}

export class ApprovalQueue {
  readonly #timeoutMs: number;
  readonly #idFactory: () => string;
  readonly #pending: PendingItem[] = [];
  readonly #listeners = new Set<(request: VisibleApprovalRequest) => void>();
  readonly #resolutionListeners = new Set<
    (id: string, reason: ApprovalDenialReason | 'user') => void
  >();
  #current: PendingItem | undefined;

  constructor(options: ApprovalQueueOptions = {}) {
    this.#timeoutMs = options.timeoutMs ?? 60_000;
    this.#idFactory = options.idFactory ?? (() => Math.random().toString(36).slice(2));
  }

  get current(): VisibleApprovalRequest | undefined {
    const current = this.#current;
    if (current === undefined) return undefined;
    return {
      id: current.id,
      sessionId: current.sessionId,
      ...(current.callerId === undefined ? {} : { callerId: current.callerId }),
      ...(current.sessionAlias === undefined ? {} : { sessionAlias: current.sessionAlias }),
      command: current.command,
      risk: current.risk,
      reasons: current.reasons,
      ...(current.kind === undefined ? {} : { kind: current.kind }),
      ...(current.inputGrantMode === undefined ? {} : { inputGrantMode: current.inputGrantMode }),
      ...(current.inputLimits === undefined ? {} : { inputLimits: current.inputLimits }),
      ...(current.text === undefined ? {} : { text: current.text }),
      ...(current.keys === undefined ? {} : { keys: current.keys }),
      ...(current.expiresAt === undefined ? {} : { expiresAt: current.expiresAt }),
      pendingCount: this.#pending.length,
    };
  }

  onRequest(listener: (request: VisibleApprovalRequest) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  onResolution(listener: (id: string, reason: ApprovalDenialReason | 'user') => void): () => void {
    this.#resolutionListeners.add(listener);
    return () => this.#resolutionListeners.delete(listener);
  }

  request(input: ApprovalRequest, signal?: AbortSignal): Promise<ApprovalResolution> {
    if (signal?.aborted) return Promise.resolve({ decision: 'denied', reason: 'cancelled' });
    return new Promise((resolve) => {
      const item: PendingItem = {
        ...input,
        id: this.#idFactory(),
        resolve: (resolution) => {
          signal?.removeEventListener('abort', cancel);
          resolve(resolution);
        },
      };
      const cancel = () => this.#finish(item, 'denied', 'cancelled');
      signal?.addEventListener('abort', cancel, { once: true });
      this.#pending.push(item);
      this.#showNext();
    });
  }

  decide(id: string, decision: unknown): boolean {
    if (decision !== 'allow_once' && decision !== 'allow_session' && decision !== 'denied')
      return false;
    if (this.#current?.id !== id) return false;
    this.#finish(this.#current, decision, 'user');
    return true;
  }

  cancelAll(): void {
    for (const item of [...this.#pending]) this.#finish(item, 'denied', 'cancelled');
    if (this.#current !== undefined) this.#finish(this.#current, 'denied', 'cancelled');
  }

  cancelSession(sessionId: string): void {
    for (const item of [...this.#pending]) {
      if (item.sessionId === sessionId) this.#finish(item, 'denied', 'cancelled');
    }
    if (this.#current?.sessionId === sessionId) {
      this.#finish(this.#current, 'denied', 'cancelled');
    }
  }

  /** 连接关闭时取消该调用方的挂起审批；结果无法回传给已关闭连接，只能拒绝。 */
  cancelCaller(callerId: string): void {
    for (const item of [...this.#pending]) {
      if (item.callerId === callerId) this.#finish(item, 'denied', 'cancelled');
    }
    if (this.#current?.callerId === callerId) {
      this.#finish(this.#current, 'denied', 'cancelled');
    }
  }

  #showNext(): void {
    if (this.#current !== undefined || this.#pending.length === 0) return;
    const item = this.#pending.shift()!;
    this.#current = item;
    item.expiresAt = Date.now() + this.#timeoutMs;
    item.timer = setTimeout(() => this.#finish(item, 'denied', 'timeout'), this.#timeoutMs);
    const visible = this.current;
    if (visible !== undefined) {
      for (const listener of this.#listeners) listener(visible);
    }
  }

  #finish(
    item: PendingItem | undefined,
    decision: ApprovalDecision,
    reason: ApprovalDenialReason,
  ): void {
    if (item === undefined) return;
    const isCurrent = this.#current === item;
    const pendingIndex = this.#pending.indexOf(item);
    if (!isCurrent && pendingIndex < 0) return;
    clearTimeout(item.timer);
    if (pendingIndex >= 0) this.#pending.splice(pendingIndex, 1);
    if (isCurrent) this.#current = undefined;
    item.resolve({ decision, reason });
    for (const listener of this.#resolutionListeners) listener(item.id, reason);
    if (isCurrent) this.#showNext();
  }
}
