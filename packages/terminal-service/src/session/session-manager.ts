import type { TerminalBackend } from '@synapse-term/domain';

import type { PtySpawnOptions, PtySpawner } from '../shell/pty-adapter.js';
import { SessionActor, type SessionActorEvent } from './session-actor.js';

// ConPTY 在首段输出前关闭时，node-pty 可能在进程退出后再等 1 秒才通知。
const DEFAULT_TERMINATION_WAIT_MS = process.platform === 'win32' ? 2_000 : 1_000;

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
  readonly #closing = new Map<string, Promise<boolean>>();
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
      if (!previous || this.#restarting.has(replaceId) || this.#closing.has(replaceId)) {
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

  async close(id: string): Promise<boolean> {
    if (this.#restarting.has(id)) throw new Error('会话正在重新启动，请稍后重试。');
    const pending = this.#closing.get(id);
    if (pending) return pending;
    const actor = this.#sessions.get(id);
    if (actor === undefined) return false;
    const closing = this.#closeActor(id, actor);
    this.#closing.set(id, closing);
    try {
      return await closing;
    } finally {
      this.#closing.delete(id);
    }
  }

  async #closeActor(id: string, actor: SessionActor): Promise<boolean> {
    await actor.terminate();
    await actor.waitForExit(this.#terminationWaitMs);
    this.#sessions.delete(id);
    actor.dispose();
    return true;
  }
}
