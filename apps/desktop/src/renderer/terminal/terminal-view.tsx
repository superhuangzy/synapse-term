import { useContext, useEffect, useLayoutEffect, useRef, type JSX } from 'react';
import type { SearchAddon } from '@xterm/addon-search';
import type { Terminal, ILink, ILinkProvider } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';

import type {
  SessionSummary,
  TerminalAppearance,
  TerminalOutputEvent,
  ThemeState,
} from '../../shared/contracts.js';
import { DEFAULT_TERMINAL_APPEARANCE } from '../../shared/contracts.js';
import { isInteractiveSession } from '../session-selection.js';
import { buildXtermTheme } from '../theme/theme-palette.js';
import { shouldHandleTerminalKey } from '../workspace/shortcuts.js';
import { prototypeTerminalMetrics, TERMINAL_FONT_STACKS } from './prototype-terminal.js';
import { SessionTerminal, TerminalWorkspaceContext } from './terminal-workspace.js';

export interface TerminalViewApi {
  terminal: {
    write(sessionId: string, data: string): Promise<void>;
    resize(sessionId: string, columns: number, rows: number): Promise<void>;
    onOutput(listener: (event: TerminalOutputEvent) => void): () => void;
  };
}

export interface TerminalSearchCommand {
  id: number;
  direction: 'next' | 'prev';
}

export interface TerminalSearchResults {
  resultIndex: number;
  resultCount: number;
}

const SEARCH_DECORATIONS = { matchOverviewRuler: '#888', activeMatchColorOverviewRuler: '#f59e0b' };

const URL_PATTERN = /https?:\/\/[^\s"'<>`]+/g;

function trimTrailingUrlPunctuation(url: string): string {
  let end = url.length;
  while (end > 0) {
    const ch = url[end - 1];
    if (ch === '.' || ch === ',' || ch === ';' || ch === ':' || ch === '!' || ch === '?') {
      end -= 1;
      continue;
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      const open = ch === ')' ? '(' : ch === ']' ? '[' : '{';
      const slice = url.slice(0, end);
      const opens = [...slice].filter((c) => c === open).length;
      const closes = [...slice].filter((c) => c === ch).length;
      if (closes > opens) {
        end -= 1;
        continue;
      }
    }
    break;
  }
  return url.slice(0, end);
}

function createWebLinkProvider(terminal: Terminal): ILinkProvider {
  return {
    provideLinks(bufferLineNumber, callback) {
      const line = terminal.buffer.active.getLine(bufferLineNumber - 1);
      if (!line) {
        callback(undefined);
        return;
      }
      const text = line.translateToString(true);
      const links: ILink[] = [];
      URL_PATTERN.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = URL_PATTERN.exec(text)) !== null) {
        const cleaned = trimTrailingUrlPunctuation(match[0]);
        if (cleaned.length <= 8) continue;
        const startX = match.index + 1;
        const endX = match.index + cleaned.length;
        links.push({
          text: cleaned,
          range: {
            start: { x: startX, y: bufferLineNumber },
            end: { x: endX, y: bufferLineNumber },
          },
          activate: () => {
            window.open(cleaned, '_blank', 'noopener,noreferrer');
          },
        });
      }
      callback(links.length > 0 ? links : undefined);
    },
  };
}

export function TerminalView({
  active = true,
  api,
  appearance = DEFAULT_TERMINAL_APPEARANCE,
  fitSignal = 0,
  initialEvents = [],
  onWriteError,
  onSearchResults,
  searchQuery = '',
  session,
  themeState,
}: {
  active?: boolean;
  api: TerminalViewApi;
  appearance?: TerminalAppearance;
  /** 布局比例变化后由父层递增；在下一帧触发 FitAddon 重新适配。 */
  fitSignal?: number;
  focusSignal?: number;
  initialEvents?: readonly TerminalOutputEvent[];
  onWriteError?: (error: unknown) => void;
  onSearchResults?: (results: TerminalSearchResults) => void;
  searchCommand?: TerminalSearchCommand | undefined;
  searchQuery?: string;
  session: SessionSummary;
  themeState: ThemeState;
}): JSX.Element {
  const workspace = useContext(TerminalWorkspaceContext);
  const hostRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const searchRef = useRef<SearchAddon | null>(null);
  const searchTimer = useRef<number | undefined>(undefined);
  const scheduleFitRef = useRef<() => void>(() => undefined);
  const measuringFont = useRef(false);
  const activeRef = useRef(active);
  const writable = useRef(isInteractiveSession(session));
  writable.current = isInteractiveSession(session);
  const writeErrorRef = useRef(onWriteError);
  writeErrorRef.current = onWriteError;
  activeRef.current = active;
  const themeStateRef = useRef(themeState);
  themeStateRef.current = themeState;
  const appearanceRef = useRef(appearance);
  appearanceRef.current = appearance;
  const initialEventsRef = useRef(initialEvents);
  const onSearchResultsRef = useRef(onSearchResults);
  onSearchResultsRef.current = onSearchResults;

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (host === null) return undefined;
    const entry =
      workspace?.acquire(session.id, appearanceRef.current, themeStateRef.current) ??
      new SessionTerminal(appearanceRef.current, themeStateRef.current);
    const { terminal, fit, search } = entry;
    terminalRef.current = terminal;
    searchRef.current = search;
    if (terminal.element) host.appendChild(terminal.element);
    else terminal.open(host);
    terminal.attachCustomKeyEventHandler(shouldHandleTerminalKey);
    const linkProvider = terminal.registerLinkProvider(createWebLinkProvider(terminal));

    let disposed = false;
    if (!workspace) {
      for (const event of [...initialEventsRef.current].sort((a, b) => a.sequence - b.sequence)) {
        if (event.sessionId === session.id) entry.write(event);
      }
    }
    let fitFrame: number | undefined;
    const scheduleFit = (): void => {
      if (fitFrame !== undefined) window.cancelAnimationFrame(fitFrame);
      fitFrame = window.requestAnimationFrame(() => {
        fitFrame = undefined;
        if (disposed || measuringFont.current || host.clientWidth < 80 || host.clientHeight < 40)
          return;
        const buffer = terminal.buffer.active;
        const reading =
          buffer.viewportY < buffer.baseY
            ? terminal.registerMarker(buffer.viewportY - buffer.baseY - buffer.cursorY)
            : undefined;
        try {
          fit.fit();
          if (reading && !reading.isDisposed && buffer.viewportY !== reading.line) {
            // 纵向 resize 会先调整缓冲区行号，滚动条仍在旧位置。
            // 通过一次相邻行位移让两者同步，再按重排后的标记定位。
            terminal.scrollLines(buffer.viewportY === 0 ? 1 : -1);
            terminal.scrollToLine(reading.line);
          }
        } finally {
          reading?.dispose();
        }
      });
    };
    scheduleFitRef.current = scheduleFit;
    scheduleFit();
    if (activeRef.current) {
      window.requestAnimationFrame(() => {
        if (disposed || !activeRef.current) return;
        // 初次显示时只填补空焦点，保留用户刚刚切到的标签、查找框或弹层。
        if (document.activeElement === document.body) terminal.focus();
      });
    }

    const disposeOutput = workspace
      ? undefined
      : api.terminal.onOutput((event) => {
          if (event.sessionId === session.id) entry.write(event);
        });
    const input = terminal.onData((data) => {
      if (!writable.current) return;
      void api.terminal.write(session.id, data).catch((error: unknown) => {
        if (!disposed && writable.current) writeErrorRef.current?.(error);
      });
    });
    const resize = terminal.onResize(({ cols, rows }) => {
      if (!writable.current) return;
      void api.terminal.resize(session.id, cols, rows).catch((error: unknown) => {
        if (!disposed && writable.current) console.error('[terminal] 调整终端尺寸失败', error);
      });
    });
    const searchResults = search.onDidChangeResults((event) => {
      if (!activeRef.current) return;
      onSearchResultsRef.current?.({
        resultIndex: event.resultIndex,
        resultCount: event.resultCount,
      });
    });
    const observer = new ResizeObserver(scheduleFit);
    observer.observe(host);
    window.addEventListener('resize', scheduleFit);

    return () => {
      disposed = true;
      scheduleFitRef.current = () => undefined;
      if (fitFrame !== undefined) window.cancelAnimationFrame(fitFrame);
      observer.disconnect();
      disposeOutput?.();
      input.dispose();
      resize.dispose();
      searchResults.dispose();
      linkProvider.dispose();
      window.removeEventListener('resize', scheduleFit);
      if (workspace) {
        search.clearDecorations();
        terminal.element?.remove();
      } else {
        entry.dispose();
      }
      terminalRef.current = null;
      searchRef.current = null;
    };
  }, [api, session.id, workspace]);

  // Theme changes only repaint the existing terminal; the instance is never
  // recreated so scrollback and output are preserved.
  useEffect(() => {
    const terminal = terminalRef.current;
    if (terminal === null) return;
    terminal.options.theme = buildXtermTheme(themeState);
    terminal.refresh(0, terminal.rows - 1);
  }, [themeState]);

  useLayoutEffect(() => {
    const terminal = terminalRef.current;
    if (terminal) terminal.options.cursorStyle = appearance.cursorStyle;
  }, [appearance.cursorStyle, session.id]);

  // xterm 用 W 测字格。加载期间保留输入、查找和实时显示，避免临时行列触发 ConPTY 重绘。
  // 字体切换后由 xterm 重新测量。scrollback 仍只在新建实例时读取。
  useLayoutEffect(() => {
    const terminal = terminalRef.current;
    if (!terminal) return;
    const family = TERMINAL_FONT_STACKS[appearance.fontFamily];
    const font = `${appearance.fontSize}px ${family}`;
    terminal.options.fontSize = appearance.fontSize;
    let cancelled = false;
    const apply = (resolved: string): void => {
      if (cancelled) return;
      terminal.options.fontFamily = resolved;
      measuringFont.current = false;
      scheduleFitRef.current();
    };
    try {
      if (document.fonts?.load && !document.fonts.check(font, 'W')) {
        measuringFont.current = true;
        terminal.options.fontFamily = 'monospace';
        void document.fonts.load(font, 'W').then(
          () => apply(family),
          () => apply('monospace'),
        );
      } else {
        apply(family);
      }
    } catch {
      apply('monospace');
    }
    return () => {
      cancelled = true;
    };
  }, [appearance.fontFamily, appearance.fontSize, session.id]);

  useEffect(() => {
    if (active) scheduleFitRef.current();
  }, [active]);

  useLayoutEffect(() => {
    const terminal = terminalRef.current;
    const search = searchRef.current;
    if (!active || !terminal || !search || !workspace) return;
    workspace.active = {
      terminal,
      step(direction) {
        if (!searchQuery) return;
        window.clearTimeout(searchTimer.current);
        const options = { decorations: SEARCH_DECORATIONS };
        if (direction === 'prev') search.findPrevious(searchQuery, options);
        else search.findNext(searchQuery, options);
      },
    };
    return () => {
      workspace.active = undefined;
    };
  }, [workspace, active, session.id, searchQuery]);

  // 窗格比例变化后重新适配行列数；只调度下一次 fit，不重建终端。
  useEffect(() => {
    if (fitSignal === 0) return;
    const frame = window.requestAnimationFrame(() => scheduleFitRef.current());
    return () => window.cancelAnimationFrame(frame);
  }, [fitSignal]);

  useLayoutEffect(() => {
    const search = searchRef.current;
    const terminal = terminalRef.current;
    if (search === null || terminal === null || !active) return;
    if (!searchQuery) {
      onSearchResultsRef.current?.({ resultIndex: -1, resultCount: 0 });
      return;
    }
    terminal.clearSelection();
    const find = () =>
      search.findNext(searchQuery, { incremental: true, decorations: SEARCH_DECORATIONS });
    // 长历史的全量高亮只在输入停顿后执行，显式翻页仍立即响应。
    if (terminal.buffer.active.length > 1000) searchTimer.current = window.setTimeout(find, 100);
    else find();
    return () => {
      window.clearTimeout(searchTimer.current);
      search.clearDecorations();
      terminal.clearSelection();
    };
  }, [active, searchQuery, session.id]);

  return (
    <div
      className="terminal-host"
      aria-label={`${session.title} 终端`}
      style={{ padding: prototypeTerminalMetrics.padding }}
    >
      <div className="terminal-surface" ref={hostRef} />
    </div>
  );
}
