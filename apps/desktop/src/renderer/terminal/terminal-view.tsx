import { useEffect, useRef, type JSX } from 'react';
import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import { Terminal, type ILink, type ILinkProvider } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';

import type {
  SessionSummary,
  TerminalAppearance,
  TerminalOutputEvent,
  ThemeState,
} from '../../shared/contracts.js';
import { DEFAULT_TERMINAL_APPEARANCE } from '../../shared/contracts.js';
import { buildXtermTheme } from '../theme/theme-palette.js';
import {
  buildPrototypeTerminalOptions,
  prototypeTerminalMetrics,
  TERMINAL_FONT_STACKS,
} from './prototype-terminal.js';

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
  focusSignal = 0,
  initialEvents = [],
  onSearchResults,
  searchCommand,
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
  onSearchResults?: (results: TerminalSearchResults) => void;
  searchCommand?: TerminalSearchCommand | undefined;
  searchQuery?: string;
  session: SessionSummary;
  themeState: ThemeState;
}): JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const searchRef = useRef<SearchAddon | null>(null);
  const scheduleFitRef = useRef<() => void>(() => undefined);
  const activeRef = useRef(active);
  activeRef.current = active;
  const themeStateRef = useRef(themeState);
  themeStateRef.current = themeState;
  const appearanceRef = useRef(appearance);
  appearanceRef.current = appearance;
  const initialEventsRef = useRef(initialEvents);
  const onSearchResultsRef = useRef(onSearchResults);
  onSearchResultsRef.current = onSearchResults;

  useEffect(() => {
    const host = hostRef.current;
    if (host === null) return undefined;
    const terminal = new Terminal({
      allowProposedApi: true,
      ...buildPrototypeTerminalOptions(appearanceRef.current),
      theme: buildXtermTheme(themeStateRef.current),
    });
    terminalRef.current = terminal;
    const fit = new FitAddon();
    const search = new SearchAddon();
    fitRef.current = fit;
    searchRef.current = search;
    terminal.loadAddon(fit);
    terminal.loadAddon(search);
    terminal.open(host);
    terminal.attachCustomKeyEventHandler((event) => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && event.shiftKey && key === 'p') return false;
      if (mod && (key === 'f' || key === 't' || key === 'w' || key === ',')) return false;
      if (event.ctrlKey && event.key === 'Tab') return false;
      if (mod && !event.shiftKey && !event.altKey && key >= '1' && key <= '9') return false;
      if (
        mod &&
        (event.key === '=' || event.key === '+' || event.key === '-' || event.key === '0')
      ) {
        return false;
      }
      return true;
    });
    const linkProvider = terminal.registerLinkProvider(createWebLinkProvider(terminal));

    const writeTerminalData = (data: string): void => {
      // 清屏语义交给 xterm 解析器按到达顺序处理：ESC[2J 保留 scrollback，
      // ESC[3J 才清除滚动历史；这里不得预先清屏或改动用户滚动位置。
      terminal.write(data);
    };
    let disposed = false;
    let lastSequence = 0;
    for (const event of [...initialEventsRef.current].sort(
      (left, right) => left.sequence - right.sequence,
    )) {
      if (event.sequence <= lastSequence) continue;
      writeTerminalData(event.data);
      lastSequence = event.sequence;
    }
    let fitFrame: number | undefined;
    const scheduleFit = (): void => {
      if (fitFrame !== undefined) window.cancelAnimationFrame(fitFrame);
      fitFrame = window.requestAnimationFrame(() => {
        fitFrame = undefined;
        if (disposed || host.clientWidth < 80 || host.clientHeight < 40) return;
        fit.fit();
      });
    };
    scheduleFitRef.current = scheduleFit;
    scheduleFit();
    if (activeRef.current) {
      window.requestAnimationFrame(() => {
        if (disposed || !activeRef.current) return;
        const activeEl = document.activeElement;
        if (
          activeEl instanceof HTMLElement &&
          activeEl.closest(
            '[role="tablist"], [role="dialog"], [role="alertdialog"], [role="search"]',
          ) !== null
        ) {
          return;
        }
        terminal.focus();
      });
    }

    const disposeOutput = api.terminal.onOutput((event) => {
      if (event.sessionId !== session.id || event.sequence <= lastSequence) return;
      lastSequence = event.sequence;
      writeTerminalData(event.data);
    });
    const input = terminal.onData((data) => {
      void api.terminal.write(session.id, data);
    });
    const resize = terminal.onResize(({ cols, rows }) => {
      void api.terminal.resize(session.id, cols, rows);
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
      disposeOutput();
      input.dispose();
      resize.dispose();
      searchResults.dispose();
      linkProvider.dispose();
      window.removeEventListener('resize', scheduleFit);
      terminal.dispose();
      terminalRef.current = null;
      fitRef.current = null;
      searchRef.current = null;
    };
  }, [api, session.id]);

  // Theme changes only repaint the existing terminal; the instance is never
  // recreated so scrollback and output are preserved.
  useEffect(() => {
    const terminal = terminalRef.current;
    if (terminal === null) return;
    terminal.options.theme = buildXtermTheme(themeState);
    terminal.refresh(0, terminal.rows - 1);
  }, [themeState]);

  // 外观变化只更新现有终端选项：不重建实例、不清空 scrollback，也不动输出订阅。
  // scrollback 在创建时固定，后续变化只对新建终端生效。
  useEffect(() => {
    const terminal = terminalRef.current;
    if (terminal === null) return;
    const fontFamily = TERMINAL_FONT_STACKS[appearance.fontFamily];
    if (
      terminal.options.fontSize === appearance.fontSize &&
      terminal.options.fontFamily === fontFamily &&
      terminal.options.cursorStyle === appearance.cursorStyle
    ) {
      return;
    }
    terminal.options.fontSize = appearance.fontSize;
    terminal.options.fontFamily = fontFamily;
    terminal.options.cursorStyle = appearance.cursorStyle;
    scheduleFitRef.current();
  }, [appearance]);

  useEffect(() => {
    if (!active) return;
    const frame = window.requestAnimationFrame(() => {
      const host = hostRef.current;
      const fit = fitRef.current;
      if (host !== null && fit !== null && host.clientWidth >= 80 && host.clientHeight >= 40) {
        fit.fit();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [active]);

  useEffect(() => {
    if (!active || focusSignal === 0) return;
    const frame = window.requestAnimationFrame(() => {
      terminalRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [active, focusSignal]);

  // 窗格比例变化后重新适配行列数；只调度下一次 fit，不重建终端。
  useEffect(() => {
    if (fitSignal === 0) return;
    const frame = window.requestAnimationFrame(() => scheduleFitRef.current());
    return () => window.cancelAnimationFrame(frame);
  }, [fitSignal]);

  useEffect(() => {
    const search = searchRef.current;
    if (search === null) return;
    if (!active || searchQuery.length === 0) {
      search.clearDecorations();
      if (active) onSearchResultsRef.current?.({ resultIndex: -1, resultCount: 0 });
      return;
    }
    search.findNext(searchQuery, {
      incremental: true,
      decorations: { matchOverviewRuler: '#888', activeMatchColorOverviewRuler: '#f59e0b' },
    });
  }, [active, searchQuery]);

  useEffect(() => {
    const search = searchRef.current;
    if (search === null || !active || searchCommand === undefined || searchQuery.length === 0) {
      return;
    }
    if (searchCommand.direction === 'prev') search.findPrevious(searchQuery);
    else search.findNext(searchQuery);
  }, [active, searchCommand, searchQuery]);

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
