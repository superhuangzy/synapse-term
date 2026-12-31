import type { TerminalBackend } from '@synapse-term/domain';

import type { PtySpawnOptions, PtySpawner } from '../shell/pty-adapter.js';
import { DEFAULT_TERMINATION_WAIT_MS, SHUTDOWN_GRACE_MS } from '../shell/pty-termination.js';
import { SessionActor, type SessionActorEvent } from './session-actor.js';

export interface SessionCreateRequest {
  id: string;
  title: string;
  terminalType: string;
  hideCompletionProbeEcho?: boolean;
  launch: PtySpawnOptions;
  onEvent?(actor: SessionActor, event: SessionActorEvent): void;
}

export interface SessionManagerOptions {
  maxSessions?: number;
  terminationWaitMs?: number;
}

interface PendingClose {
  termination: Promise<void>;
  cleanup?: Promise<boolean>;
  session?: Promise<boolean>;
  shutdown?: Promise<boolean>;
}

export class SessionResourceError extends Error {
  readonly code: 'session_limit_reached' | 'session_exists';

  constructor(code: 'session_limit_reached' | 'session_exists', message: string) {
    super(message);
    this.name = 'SessionResourceError';
    this.code = code;
  }
}

export class SessionManager {
  readonly #spawner: PtySpawner;
  readonly #maxSessions: number;
  readonly #terminationWaitMs: number;
  #sessions = new Map<string, SessionActor>();
  readonly #closing = new WeakMap<SessionActor, PendingClose>();
  readonly #reservedIds = new Set<string>();
  readonly #restarting = new Set<string>();

  constructor(spawner: PtySpawner, options: SessionManagerOptions = {}) {
    this.#spawner = spawner;
    this.#maxSessions = options.maxSessions ?? 20;
    this.#terminationWaitMs = options.terminationWaitMs ?? DEFAULT_TERMINATION_WAIT_MS;
    if (!Number.isInteger(this.#maxSessions) || this.#maxSessions < 1) {
      throw new RangeError('maxSessions must be a positive integer');
    }
    if (!Number.isFinite(this.#terminationWaitMs) || this.#terminationWaitMs < 0) {
      throw new RangeError('terminationWaitMs must be non-negative');
    }
  }

  get activeCount(): number {
    return this.#sessions.size;
  }

  async create(config: SessionCreateRequest, replaceId?: string): Promise<SessionActor> {
    const { id } = config;
    const previous = replaceId === undefined ? undefined : this.#sessions.get(replaceId);
    if (replaceId !== undefined) {
      if (!previous || this.#restarting.has(replaceId) || this.#closing.has(previous)) {
        throw new Error('目标会话已移除或正在处理中。');
      }
      const { pty } = previous.snapshot;
      if (pty !== 'exited' && pty !== 'failed' && pty !== 'interrupted') {
        throw new Error('只能重新启动已结束的会话。');
      }
    } else if (
      this.#sessions.size + this.#reservedIds.size - this.#restarting.size >=
      this.#maxSessions
    ) {
      throw new SessionResourceError('session_limit_reached', 'active Session limit reached');
    }
    if (this.#sessions.has(id) || this.#reservedIds.has(id)) {
      throw new SessionResourceError('session_exists', `Session ${id} already exists`);
    }

    // 替换沿用旧项的名额，启动成功前保留旧项及其在列表中的位置。
    this.#reservedIds.add(id);
    if (replaceId !== undefined) this.#restarting.add(replaceId);
    try {
      const actor = await this.#spawn(config);
      if (previous) {
        this.#sessions = new Map(
          [...this.#sessions].map(([key, value]) =>
            value === previous ? [id, actor] : [key, value],
          ),
        );
        previous.dispose();
      } else {
        this.#sessions.set(id, actor);
      }
      return actor;
    } finally {
      this.#reservedIds.delete(id);
      if (replaceId !== undefined) this.#restarting.delete(replaceId);
    }
  }

  async #spawn(config: SessionCreateRequest): Promise<SessionActor> {
    const backend: TerminalBackend = this.#spawner.spawn(config.launch);
    let actor: SessionActor | undefined;
    try {
      actor = new SessionActor(config.id, backend, {
        title: config.title,
        terminalType: config.terminalType,
        ...(config.hideCompletionProbeEcho === undefined
          ? {}
          : { hideCompletionProbeEcho: config.hideCompletionProbeEcho }),
        columns: config.launch.columns,
        rows: config.launch.rows,
      });
      if (config.onEvent) actor.onEvent(config.onEvent.bind(config, actor));
      await actor.markPtyRunning();
      return actor;
    } catch (error) {
      actor?.dispose();
      backend.terminate();
      throw error;
    }
  }

  get(id: string): SessionActor | undefined {
    return this.#sessions.get(id);
  }

  list(): SessionActor[] {
    return [...this.#sessions.values()];
  }

  async close(id: string, reason: 'session' | 'shutdown' = 'session'): Promise<boolean> {
    if (this.#restarting.has(id)) throw new Error('会话正在重新启动，请稍后重试。');
    const actor = this.#sessions.get(id);
    if (actor === undefined) return false;
    const key = SHUTDOWN_GRACE_MS === 0 ? 'session' : reason;
    let pending = this.#closing.get(actor);
    if (pending?.[key]) return pending[key];
    // 关闭与退出应用可重叠，沿用同一次终止请求，各自按对应期限等待。
    if (!pending) {
      pending = { termination: actor.terminate() };
      this.#closing.set(actor, pending);
    }
    const waitMs = this.#terminationWaitMs + (key === 'shutdown' ? SHUTDOWN_GRACE_MS : 0);
    pending[key] = this.#closeActor(id, actor, pending, waitMs);
    try {
      return await pending[key];
    } finally {
      delete pending[key];
      if (!pending.session && !pending.shutdown) this.#closing.delete(actor);
    }
  }

  async #closeActor(
    id: string,
    actor: SessionActor,
    pending: PendingClose,
    waitMs: number,
  ): Promise<boolean> {
    await pending.termination;
    await actor.waitForExit(waitMs);
    // 退出已确认的等待方共享清理结果，包括释放订阅时抛出的异常。
    pending.cleanup ??= Promise.resolve().then(() => {
      if (this.#sessions.get(id) === actor) this.#sessions.delete(id);
      actor.dispose();
      return true;
    });
    return pending.cleanup;
  }
}
