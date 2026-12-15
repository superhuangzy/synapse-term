import {
  createContext,
  useLayoutEffect,
  useMemo,
  type JSX,
  type ReactNode,
  type RefObject,
} from 'react';
import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import { Terminal } from '@xterm/xterm';

import type {
  SessionSummary,
  TerminalAppearance,
  TerminalOutputEvent,
  ThemeState,
} from '../../shared/contracts.js';
import { buildXtermTheme } from '../theme/theme-palette.js';
import { buildPrototypeTerminalOptions } from './prototype-terminal.js';
import type { TerminalSearchCommand, TerminalViewApi } from './terminal-view.js';

type PendingOutput = RefObject<Map<string, TerminalOutputEvent[]>>;
const BATCH_SIZE = 64 * 1024;

/** 窗格换绑只移动显示位置。解析器、scrollback 与最后一次输出序号均属于 Session。 */
export class SessionTerminal {
  readonly terminal: Terminal;
  readonly fit = new FitAddon();
  readonly search = new SearchAddon();
  private lastSequence = 0;
  private pending: string[] = [];
  private writing = false;
  private disposed = false;

  constructor(appearance: TerminalAppearance, themeState: ThemeState | undefined) {
    this.terminal = new Terminal({
      allowProposedApi: true,
      ...buildPrototypeTerminalOptions(appearance),
      ...(themeState && { theme: buildXtermTheme(themeState) }),
    });
    this.terminal.loadAddon(this.fit);
    this.terminal.loadAddon(this.search);
  }

  write(event: TerminalOutputEvent): void {
    if (this.disposed || event.sequence <= this.lastSequence) return;
    this.lastSequence = event.sequence;
    const tail = this.pending.length - 1;
    if (tail >= 0 && this.pending[tail]!.length + event.data.length <= BATCH_SIZE) {
      this.pending[tail] += event.data;
    } else {
      this.pending.push(event.data);
    }
    if (!this.writing) this.drain();
  }

  // xterm 解析完成后才提交下一批。隐藏时不依赖可见帧，控制码按原顺序解析。
  private drain = (): void => {
    const data = this.pending.shift();
    this.writing = data !== undefined;
    if (data !== undefined && !this.disposed) this.terminal.write(data, this.drain);
  };

  dispose(): void {
    this.disposed = true;
    this.pending.length = 0;
    this.terminal.dispose();
  }
}

class TerminalWorkspace {
  active:
    | { terminal: Terminal; step: (direction: TerminalSearchCommand['direction']) => void }
    | undefined;
  private readonly terminals = new Map<string, SessionTerminal>();
  private known = new Set<string>();

  constructor(private readonly output: PendingOutput) {}

  acquire(
    id: string,
    appearance: TerminalAppearance,
    theme: ThemeState | undefined,
  ): SessionTerminal {
    let entry = this.terminals.get(id);
    if (!entry) {
      entry = new SessionTerminal(appearance, theme);
      this.terminals.set(id, entry);
      const early = this.output.current.get(id);
      if (early) {
        this.output.current.delete(id);
        for (const event of early.sort((a, b) => a.sequence - b.sequence)) entry.write(event);
      }
    }
    return entry;
  }

  retain(sessions: readonly SessionSummary[]): void {
    this.known = new Set(sessions.map((session) => session.id));
    for (const [id, entry] of this.terminals) {
      if (this.known.has(id)) continue;
      this.terminals.delete(id);
      this.output.current.delete(id);
      entry.dispose();
    }
  }

  receive(
    event: TerminalOutputEvent,
    appearance: TerminalAppearance,
    theme: ThemeState | undefined,
  ): boolean {
    if (!this.known.has(event.sessionId)) return false;
    this.acquire(event.sessionId, appearance, theme).write(event);
    return true;
  }
}

// 现有工作区订阅持有这个窗口独有的 ref。首次输出可能早于创建响应和终端挂载。
const receivers = new WeakMap<PendingOutput, (event: TerminalOutputEvent) => boolean>();
export function dispatchTerminalOutput(output: PendingOutput, event: TerminalOutputEvent): void {
  if (receivers.get(output)?.(event)) return;
  const pending = output.current.get(event.sessionId);
  if (pending) pending.push(event);
  else output.current.set(event.sessionId, [event]);
}

export const TerminalWorkspaceContext = createContext<TerminalWorkspace | null>(null);

export function TerminalWorkspaceProvider({
  api,
  sessions,
  appearance,
  themeState,
  outputHistoryRef,
  focusSignal,
  searchCommand,
  children,
}: {
  api: TerminalViewApi;
  sessions: readonly SessionSummary[];
  appearance: TerminalAppearance;
  themeState: ThemeState | undefined;
  focusSignal: number;
  searchCommand: TerminalSearchCommand | undefined;
  outputHistoryRef: PendingOutput;
  children: ReactNode;
}): JSX.Element {
  const workspace = useMemo(() => new TerminalWorkspace(outputHistoryRef), [api, outputHistoryRef]);
  useLayoutEffect(() => {
    receivers.set(outputHistoryRef, (event) => workspace.receive(event, appearance, themeState));
    return () => {
      receivers.delete(outputHistoryRef);
    };
  }, [workspace, outputHistoryRef, appearance, themeState]);
  useLayoutEffect(() => workspace.retain(sessions), [workspace, sessions]);

  // 命令属于触发它的这次提交。窗格重绑、切换或再挂载都不重放上一次请求。
  useLayoutEffect(() => {
    if (
      !focusSignal ||
      document.activeElement?.closest(
        '[role="dialog"], [role="alertdialog"], [role="search"], [role="menu"], .session-all-popover',
      )
    )
      return;
    workspace.active?.terminal.focus();
  }, [workspace, focusSignal]);
  useLayoutEffect(() => {
    if (searchCommand) workspace.active?.step(searchCommand.direction);
  }, [workspace, searchCommand]);
  useLayoutEffect(
    () => () => {
      workspace.retain([]);
      outputHistoryRef.current.clear();
    },
    [workspace, outputHistoryRef],
  );
  return (
    <TerminalWorkspaceContext.Provider value={workspace}>
      {children}
    </TerminalWorkspaceContext.Provider>
  );
}
