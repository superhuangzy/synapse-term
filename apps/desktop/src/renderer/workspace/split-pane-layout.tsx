import { Columns2, Rows2, X } from 'lucide-react';
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react';

import type {
  DesktopApi,
  SessionSummary,
  TerminalAppearance,
  TerminalOutputEvent,
  ThemeState,
} from '../../preload/preload-api.js';
import type { ShortcutPreset } from '../../shared/contracts.js';
import { hasOverlayFocus } from '../feedback/dialog-navigation.js';
import { getSessionLabel } from '../session-alias.js';
import type { TerminalSearchResults } from '../terminal/terminal-view.js';
import { minimumPaneSize, splitRange } from './layout/pane-geometry.js';
import type {
  LayoutNode,
  PaneDirection,
  PaneLeaf,
  PaneSplit,
  SplitPath,
} from './layout/pane-tree.js';
import { getShortcutLabel } from './shortcuts.js';
import { TerminalPane } from './terminal-pane.js';
import type { ViewMode } from './types.js';
import type { WorkspaceExecution } from './use-mcp-workspace.js';

const RATIO_STEP = 0.05;

interface PaneRenderContext {
  api: DesktopApi;
  appearance: TerminalAppearance;
  busy: boolean;
  executions: Map<string, WorkspaceExecution>;
  fitSignal: number;
  focusSignal: number;
  focusedPaneId: string;
  hasMultiplePanes: boolean;
  isMac: boolean;
  shortcutPreset: ShortcutPreset;
  isSearchOpen: boolean;
  onClosePane: (paneId: string) => void;
  onCloseSession: (session: SessionSummary) => void;
  onFocusPane: (paneId: string, options?: { focusTerminal?: boolean }) => void;
  onOpenNewSession: () => void;
  onRestartSession: (session: SessionSummary) => Promise<void>;
  onSearchClose: () => void;
  onSearchQueryChange: (query: string) => void;
  onSearchResults: (results: TerminalSearchResults) => void;
  onSearchStep: (direction: 'next' | 'prev') => void;
  onSplitPane: (direction: PaneDirection) => void;
  onSplitRatioChange: (path: SplitPath, ratio: number) => void;
  outputHistoryRef: RefObject<Map<string, TerminalOutputEvent[]>>;
  requestFit: () => void;
  restartingSessionId: string | undefined;
  searchInputRef: RefObject<HTMLInputElement | null>;
  searchQuery: string;
  searchResults: TerminalSearchResults;
  sessions: SessionSummary[];
  themeState: ThemeState | undefined;
  view: ViewMode;
}

/**
 * 工作区分屏布局：按布局树渲染窗格与分隔条。
 * 布局只影响显示与焦点，不改变 Session 身份或 PTY 生命周期。
 */
export function SplitPaneLayout({
  api,
  appearance,
  busy,
  executions,
  focusSignal,
  focusedPaneId,
  isMac = false,
  shortcutPreset = 'default',
  isSearchOpen,
  layout,
  onClosePane,
  onCloseSession,
  onFocusPane,
  onOpenNewSession,
  onRestartSession,
  onSearchClose,
  onSearchQueryChange,
  onSearchResults,
  onSearchStep,
  onSplitPane,
  onSplitRatioChange,
  outputHistoryRef,
  restartingSessionId,
  searchInputRef,
  searchQuery,
  searchResults,
  sessions,
  themeState,
  view,
}: {
  api: DesktopApi;
  appearance: TerminalAppearance;
  busy: boolean;
  executions: Map<string, WorkspaceExecution>;
  focusSignal: number;
  focusedPaneId: string;
  isMac?: boolean;
  restartingSessionId?: string | undefined;
  shortcutPreset?: ShortcutPreset | undefined;
  isSearchOpen: boolean;
  layout: LayoutNode;
  onClosePane: (paneId: string) => void;
  onCloseSession: (session: SessionSummary) => void;
  onFocusPane: (paneId: string, options?: { focusTerminal?: boolean }) => void;
  onOpenNewSession: () => void;
  onRestartSession: (session: SessionSummary) => Promise<void>;
  onSearchClose: () => void;
  onSearchQueryChange: (query: string) => void;
  onSearchResults: (results: TerminalSearchResults) => void;
  onSearchStep: (direction: 'next' | 'prev') => void;
  onSplitPane: (direction: PaneDirection) => void;
  onSplitRatioChange: (path: SplitPath, ratio: number) => void;
  outputHistoryRef: RefObject<Map<string, TerminalOutputEvent[]>>;
  searchInputRef: RefObject<HTMLInputElement | null>;
  searchQuery: string;
  searchResults: TerminalSearchResults;
  sessions: SessionSummary[];
  themeState: ThemeState | undefined;
  view: ViewMode;
}): JSX.Element {
  const viewportRef = useRef<HTMLDivElement>(null);
  const minimum = minimumPaneSize(layout);
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || view !== 'workspace') return;
    const revealFocus = (): void => {
      if (
        viewport.scrollWidth <= viewport.clientWidth &&
        viewport.scrollHeight <= viewport.clientHeight
      )
        return;
      viewport.querySelector<HTMLElement>('[data-pane-id][data-focused="true"]')?.scrollIntoView?.({
        block: 'nearest',
        inline: 'nearest',
      });
    };
    revealFocus();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(revealFocus);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [focusedPaneId, minimum.width, minimum.height, view]);

  const [fitSignal, setFitSignal] = useState(0);
  const requestFit = useCallback((): void => {
    window.requestAnimationFrame(() => setFitSignal((count) => count + 1));
  }, []);

  const context: PaneRenderContext = {
    api,
    appearance,
    busy,
    executions,
    fitSignal,
    focusSignal,
    focusedPaneId,
    hasMultiplePanes: layout.type === 'split',
    isMac,
    shortcutPreset,
    isSearchOpen,
    onClosePane,
    onCloseSession,
    onFocusPane,
    onOpenNewSession,
    onRestartSession,
    onSearchClose,
    onSearchQueryChange,
    onSearchResults,
    onSearchStep,
    onSplitPane,
    onSplitRatioChange,
    outputHistoryRef,
    requestFit,
    restartingSessionId,
    searchInputRef,
    searchQuery,
    searchResults,
    sessions,
    themeState,
    view,
  };

  return (
    <main className="prototype-workspace relative flex min-w-0 flex-1 overflow-hidden">
      <div
        aria-label="活动终端"
        className="split-pane-layout"
        id="active-terminal-panel"
        ref={viewportRef}
        role="tabpanel"
      >
        <div
          className="split-pane-content"
          style={{ minWidth: minimum.width, minHeight: minimum.height }}
        >
          <LayoutBranch context={context} node={layout} path={[]} />
        </div>
      </div>
    </main>
  );
}

function LayoutBranch({
  context,
  node,
  path,
}: {
  context: PaneRenderContext;
  node: LayoutNode;
  path: SplitPath;
}): JSX.Element {
  if (node.type === 'pane') {
    return <PaneView context={context} leaf={node} />;
  }

  return <SplitBranch context={context} node={node} path={path} />;
}

function SplitBranch({
  context,
  node,
  path,
}: {
  context: PaneRenderContext;
  node: Extract<LayoutNode, { type: 'split' }>;
  path: SplitPath;
}): JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(0);
  const axis = node.direction === 'row' ? 'width' : 'height';
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (container === null) return;
    const measure = (): void => setSize(container.getBoundingClientRect()[axis]);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, [axis]);
  const range = splitRange(node, size);

  return (
    <div
      className={`split-pane-split is-${node.direction}`}
      data-split-path={path.join('.')}
      ref={containerRef}
    >
      <div className="split-pane-slot" style={{ flexGrow: range.ratio }}>
        <LayoutBranch context={context} node={node.first} path={[...path, 'first']} />
      </div>
      <PaneDivider
        containerRef={containerRef}
        node={node}
        onChange={(ratio) => context.onSplitRatioChange(path, ratio)}
        onCommit={context.requestFit}
        range={range}
      />
      <div className="split-pane-slot" style={{ flexGrow: 1 - range.ratio }}>
        <LayoutBranch context={context} node={node.second} path={[...path, 'second']} />
      </div>
    </div>
  );
}

function PaneView({ context, leaf }: { context: PaneRenderContext; leaf: PaneLeaf }): JSX.Element {
  const session = context.sessions.find((item) => item.id === leaf.sessionId);
  const label =
    session && context.hasMultiplePanes ? getSessionLabel(session, context.sessions) : undefined;
  const isFocused = context.focusedPaneId === leaf.paneId;
  const execution = session === undefined ? undefined : context.executions.get(session.id);
  const emptyPaneRef = useRef<HTMLElement>(null);
  const collapseRef = useRef<HTMLButtonElement>(null);
  const focusedEmpty = isFocused && session === undefined;
  const canCollapse = focusedEmpty && context.hasMultiplePanes;
  const singleEmpty = focusedEmpty && !context.hasMultiplePanes && context.sessions.length > 0;
  useLayoutEffect(() => {
    if (!focusedEmpty || context.view !== 'workspace' || hasOverlayFocus()) return;
    // 切入分屏的空窗格要离开旧终端。单窗格只接管关闭后空出的焦点。
    if (canCollapse) collapseRef.current?.focus({ preventScroll: true });
    else if (document.activeElement === document.body) {
      emptyPaneRef.current?.focus({ preventScroll: true });
    }
  }, [focusedEmpty, canCollapse, context.focusSignal, context.view]);

  return (
    <section
      aria-label={session === undefined ? '空窗格' : `${session.title} 窗格`}
      className="split-pane"
      data-focused={isFocused ? 'true' : 'false'}
      data-pane-id={leaf.paneId}
      data-session-id={session?.id ?? ''}
      ref={singleEmpty ? emptyPaneRef : undefined}
      tabIndex={singleEmpty ? -1 : undefined}
      onFocusCapture={(event) => {
        // xterm 也可在非主键按下时自行获得焦点，只同步绑定，不再触发一次聚焦。
        if (!isFocused && event.target.classList.contains('xterm-helper-textarea')) {
          context.onFocusPane(leaf.paneId, { focusTerminal: false });
        }
      }}
      onPointerDown={(event: PointerEvent<HTMLElement>) => {
        if (event.button !== 0) return;
        const target = event.target instanceof Element ? event.target : null;
        const interactive =
          target !== null &&
          target.closest('button, input, textarea, select, a, [role="separator"]') !== null;
        // 点击按钮或输入框时只切换焦点窗格，不把键盘焦点从控件上抢走。
        context.onFocusPane(leaf.paneId, { focusTerminal: !interactive });
      }}
    >
      {canCollapse && (
        <div aria-label="窗格操作" className="pane-toolbar" role="toolbar">
          <button
            aria-label="收起空窗格"
            className="pane-toolbar-button"
            onClick={() => context.onClosePane(leaf.paneId)}
            ref={collapseRef}
            title="收起空窗格"
            type="button"
          >
            <X aria-hidden="true" size={14} />
          </button>
        </div>
      )}
      {session !== undefined && isFocused && (
        <div aria-label="窗格操作" className="pane-toolbar" role="toolbar">
          <button
            aria-label="向右拆分窗格"
            className="pane-toolbar-button"
            disabled={context.busy}
            onClick={() => context.onSplitPane('row')}
            title={`向右拆分窗格 (${getShortcutLabel('splitRight', context.isMac, context.shortcutPreset)})`}
            type="button"
          >
            <Columns2 aria-hidden="true" size={14} />
          </button>
          <button
            aria-label="向下拆分窗格"
            className="pane-toolbar-button"
            disabled={context.busy}
            onClick={() => context.onSplitPane('column')}
            title={`向下拆分窗格 (${getShortcutLabel('splitDown', context.isMac, context.shortcutPreset)})`}
            type="button"
          >
            <Rows2 aria-hidden="true" size={14} />
          </button>
          <button
            aria-label="关闭窗格"
            className="pane-toolbar-button"
            disabled={context.busy}
            onClick={() => context.onClosePane(leaf.paneId)}
            title="关闭窗格"
            type="button"
          >
            <X aria-hidden="true" size={14} />
          </button>
        </div>
      )}
      <div className="prototype-terminal pane-terminal flex min-h-0 min-w-0 flex-1 flex-col">
        <TerminalPane
          api={context.api}
          appearance={context.appearance}
          busy={context.busy}
          execution={execution}
          fitSignal={context.fitSignal}
          hasSessions={context.sessions.length > 0}
          isFocused={isFocused}
          isRestarting={session !== undefined && session.id === context.restartingSessionId}
          paneLabel={label}
          isSearchOpen={context.isSearchOpen}
          onCloseSession={context.onCloseSession}
          onOpenNewSession={context.onOpenNewSession}
          onRestartSession={context.onRestartSession}
          onSearchClose={context.onSearchClose}
          onSearchQueryChange={context.onSearchQueryChange}
          onSearchResults={context.onSearchResults}
          onSearchStep={context.onSearchStep}
          outputHistoryRef={context.outputHistoryRef}
          searchInputRef={context.searchInputRef}
          searchQuery={context.searchQuery}
          searchResults={context.searchResults}
          session={session}
          themeState={context.themeState}
          view={context.view}
        />
      </div>
    </section>
  );
}

function PaneDivider({
  containerRef,
  node,
  onChange,
  onCommit,
  range,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  node: PaneSplit;
  onChange: (ratio: number) => void;
  onCommit: () => void;
  range: ReturnType<typeof splitRange>;
}): JSX.Element {
  const { direction } = node;
  const dragRef = useRef<{ bounds: ReturnType<typeof splitRange>; start: number } | undefined>(
    undefined,
  );
  const frame = useRef<number | undefined>(undefined);
  const pendingRatio = useRef<number | undefined>(undefined);
  useLayoutEffect(
    () => () => {
      if (frame.current !== undefined) window.cancelAnimationFrame(frame.current);
    },
    [],
  );
  const flush = (): void => {
    frame.current = undefined;
    if (pendingRatio.current !== undefined) onChange(pendingRatio.current);
    pendingRatio.current = undefined;
  };

  const finishDrag = (): void => {
    if (dragRef.current === undefined) return;
    dragRef.current = undefined;
    if (frame.current !== undefined) window.cancelAnimationFrame(frame.current);
    flush();
    onCommit();
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const decreaseKey = direction === 'row' ? 'ArrowLeft' : 'ArrowUp';
    const increaseKey = direction === 'row' ? 'ArrowRight' : 'ArrowDown';
    if (event.key !== decreaseKey && event.key !== increaseKey) return;
    event.preventDefault();
    const delta = event.key === increaseKey ? RATIO_STEP : -RATIO_STEP;
    onChange(range.clamp(range.ratio + delta));
    onCommit();
  };

  return (
    <div
      aria-label={direction === 'row' ? '调整左右窗格比例' : '调整上下窗格比例'}
      aria-orientation={direction === 'row' ? 'vertical' : 'horizontal'}
      aria-valuemax={Math.round(range.max * 100)}
      aria-valuemin={Math.round(range.min * 100)}
      aria-valuenow={Math.round(range.ratio * 100)}
      className={`split-pane-divider is-${direction}`}
      onKeyDown={handleKeyDown}
      onPointerCancel={finishDrag}
      onLostPointerCapture={finishDrag}
      onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) return;
        const container = containerRef.current;
        if (container === null) return;
        const rect = container.getBoundingClientRect();
        const size = direction === 'row' ? rect.width : rect.height;
        const bounds = splitRange(node, size);
        if (bounds.available <= 0) return;
        event.preventDefault();
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // jsdom 等环境没有指针捕获；测试直接派发指针事件。
        }
        dragRef.current = {
          bounds,
          start: direction === 'row' ? event.clientX : event.clientY,
        };
      }}
      onPointerMove={(event: PointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current;
        if (drag === undefined) return;
        const current = direction === 'row' ? event.clientX : event.clientY;
        const { bounds, start } = drag;
        const queued = pendingRatio.current !== undefined;
        pendingRatio.current = bounds.clamp(bounds.ratio + (current - start) / bounds.available);
        if (!queued) frame.current = window.requestAnimationFrame(flush);
      }}
      onPointerUp={finishDrag}
      role="separator"
      tabIndex={0}
    />
  );
}
