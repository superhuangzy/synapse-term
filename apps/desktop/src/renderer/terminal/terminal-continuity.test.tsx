// @vitest-environment jsdom
import { SearchAddon } from '@xterm/addon-search';
import { Terminal } from '@xterm/xterm';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { App } from '../app.js';
import { createMockDesktopApi } from '../mock-api.js';

let root: Root;
let api: ReturnType<typeof createMockDesktopApi>;
let subscriptions: number;
let glyphHeight = 16;
const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;

async function frame(): Promise<void> {
  await act(async () => {
    const callbacks = [...frames.values()];
    frames.clear();
    for (const callback of callbacks) callback(0);
  });
}

function tabs(): HTMLButtonElement[] {
  return [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
}

function terminal(id = 'session-1'): Terminal {
  const host = document.querySelector(`[data-session-id="${id}"] .xterm`);
  const term = vi
    .mocked(Terminal.prototype.open)
    .mock.contexts.find(
      (item): item is Terminal => item instanceof Terminal && item.element === host,
    );
  if (!term) throw new Error(`找不到 ${id} 的终端`);
  return term;
}

async function press(key: string, options: KeyboardEventInit = {}): Promise<void> {
  await act(async () => {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options }),
    );
  });
}

async function selectTab(index: number): Promise<void> {
  await act(async () => tabs()[index]?.click());
  await frame();
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++frameId, callback);
    return frameId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  vi.stubGlobal('matchMedia', () => ({
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  Element.prototype.scrollIntoView = vi.fn();
  // jsdom 不排版，提供固定字格尺寸，让 xterm 的真实滚动路径可以计算像素偏移。
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.classList.contains('xterm-char-measure-element')
      ? 8 * (this.textContent?.length ?? 0)
      : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.classList.contains('xterm-char-measure-element') ? glyphHeight : 0;
  });
  vi.spyOn(Terminal.prototype, 'open');
  window.history.replaceState({}, '', '/?sessions=2');
  api = createMockDesktopApi();
  const subscribe = api.terminal.onOutput;
  subscriptions = 0;
  api.terminal.onOutput = (listener) => {
    subscriptions++;
    const stop = subscribe(listener);
    return () => {
      subscriptions--;
      stop();
    };
  };
  window.synapseTerm = api;
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => root.render(<App />));
  await frame();
});

afterEach(async () => {
  await act(async () => root.unmount());
  expect(subscriptions).toBe(0);
  frames.clear();
  glyphHeight = 16;
  Reflect.deleteProperty(document, 'fonts');
  delete window.synapseTerm;
  delete window.__synapseMockTerminalOutput;
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('保留超过 4096 次重绘前的首行、阅读位置和隐藏期间有序输出，拆分和折叠不重建', async () => {
  const a = terminal();
  const emit = (data: string): void => window.__synapseMockTerminalOutput?.('session-1', data);
  emit('FIRST-MARK\r\n\x1b[?2004h');
  for (let i = 0; i < 4097; i++) emit(`\rprogress ${i}`);
  emit('\r\n' + Array.from({ length: 50 }, (_, index) => `line ${index}`).join('\r\n'));
  await vi.waitFor(() =>
    expect(a.buffer.active.getLine(51)?.translateToString(true)).toBe('line 49'),
  );
  a.scrollToLine(5);
  await frame();
  expect(a.buffer.active.viewportY).toBe(5);
  await selectTab(1);
  await act(async () => {
    emit('\r\nfirst');
    emit(' second');
  });
  await selectTab(0);
  expect(terminal() === a).toBe(true);
  await vi.waitFor(() =>
    expect(a.buffer.active.getLine(52)?.translateToString(true)).toBe('first second'),
  );
  expect(a.buffer.active.getLine(1)?.translateToString(true)).toBe('progress 4096');
  expect(a.modes.bracketedPasteMode).toBe(true);
  expect(a.buffer.active.viewportY).toBe(5);
  await press('D', { ctrlKey: true, shiftKey: true });
  await frame();
  expect(document.querySelectorAll('[data-pane-id]')).toHaveLength(2);
  expect(terminal() === a).toBe(true);
  const created = terminal('mock-session-3');
  const dispose = vi.spyOn(created, 'dispose');
  // Mock 在创建返回前先发出首段输出。
  await vi.waitFor(() =>
    expect(created.buffer.active.getLine(1)?.translateToString(true)).toContain('已就绪'),
  );
  await act(async () =>
    document.querySelector<HTMLButtonElement>('[aria-label="关闭窗格"]')?.click(),
  );
  const confirm = [
    ...document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button'),
  ].find((button) => button.textContent?.includes('关闭'));
  expect(confirm).toBeDefined();
  await act(async () => confirm?.click());
  await frame();
  expect(document.querySelectorAll('[data-pane-id]')).toHaveLength(1);
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(terminal() === a).toBe(true);
  expect(a.buffer.active.viewportY).toBe(5);
  expect(a.buffer.active.getLine(0)?.translateToString(true)).toBe('FIRST-MARK');
  expect(subscriptions).toBe(1);
});

async function searchFor(query: string): Promise<void> {
  const input = document.querySelector<HTMLInputElement>('[role="search"] input');
  if (!input) throw new Error('未打开查找');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  await act(async () => {
    setter?.call(input, query);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

it('长历史合并连续输入，Enter 立即查找最新词且不再延迟重放', async () => {
  const a = terminal();
  await new Promise<void>((resolve) => a.write('row\r\n'.repeat(1200) + 'target', resolve));
  const find = vi.spyOn(SearchAddon.prototype, 'findNext');
  await press('f', { ctrlKey: true });
  await frame();
  await searchFor('tar');
  await searchFor('target');
  expect(find).not.toHaveBeenCalled();
  await press('Enter');
  expect(find).toHaveBeenCalledExactlyOnceWith('target', expect.anything());
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 160));
  });
  expect(find).toHaveBeenCalledOnce();
});

it('查找在焦点终端逐次正反循环，换词、关闭再开和切换目标都不重播翻页', async () => {
  const a = terminal();
  const write = vi.spyOn(api.terminal, 'write');
  window.__synapseMockTerminalOutput?.('session-1', 'alpha alpha alpha\r\nbeta beta beta');
  await vi.waitFor(() =>
    expect(a.buffer.active.getLine(1)?.translateToString(true)).toBe('beta beta beta'),
  );
  const count = (): string | null | undefined =>
    document.querySelector('.terminal-search-count')?.textContent;
  await press('f', { ctrlKey: true });
  await frame();
  await searchFor('alpha');
  expect(count()).toBe('1/3');
  await press('Enter');
  expect(count()).toBe('2/3');
  expect(a.getSelectionPosition()?.start.x).toBe(6);
  await press('Enter', { shiftKey: true });
  expect(count()).toBe('1/3');
  await press('Enter', { shiftKey: true });
  expect(count()).toBe('3/3');
  await press('Enter');
  expect(count()).toBe('1/3');
  await searchFor('beta');
  expect(count()).toBe('1/3');
  expect(a.getSelectionPosition()?.start.x).toBe(0);
  await press('Enter');
  await press('Escape');
  await frame();
  await press('f', { ctrlKey: true });
  await frame();
  await searchFor('beta');
  expect(count()).toBe('1/3');
  await press('Enter');
  await selectTab(1);
  expect(count()).toBe('0/0');
  await selectTab(0);
  expect(count()).toBe('1/3');
  expect(write).not.toHaveBeenCalled();
});

it('鼠标选择后的标签方向键保留标签焦点，已有窗格与新绑定一致，查找和模态不被旧请求抢焦', async () => {
  const write = vi.spyOn(api.terminal, 'write');
  await selectTab(1);
  tabs()[1]?.focus();
  await press('ArrowLeft', { keyCode: 37 });
  await frame();
  await frame();
  expect(document.activeElement === tabs()[0]).toBe(true);
  await selectTab(0);
  await press('D', { ctrlKey: true, shiftKey: true });
  await frame();
  tabs()[2]?.focus();
  await press('Home', { keyCode: 36 });
  await frame();
  await frame();
  expect(document.activeElement === tabs()[0]).toBe(true);
  await act(async () => tabs()[0]?.click());
  await press('f', { ctrlKey: true });
  await frame();
  await frame();
  expect(document.activeElement?.closest('[role="search"]')).toBeTruthy();
  await press('Escape');
  await frame();
  expect(document.activeElement).toBe(terminal().textarea);
  await act(async () => tabs()[0]?.click());
  await press('w', { ctrlKey: true });
  await frame();
  await frame();
  expect(document.activeElement?.closest('[role="alertdialog"]')).toBeTruthy();
  expect(write).not.toHaveBeenCalled();
});

it('窗格变窄并减少可见行时，重排前正在阅读的行仍在顶部', async () => {
  const a = terminal();
  const text = ['x'.repeat(74), ...Array.from({ length: 70 }, (_, index) => `entry-${index}`)].join(
    '\r\n',
  );
  window.__synapseMockTerminalOutput?.('session-1', text);
  await vi.waitFor(() =>
    expect(a.buffer.active.getLine(70)?.translateToString(true)).toBe('entry-69'),
  );
  const first = (): string | undefined =>
    a.buffer.active.getLine(a.buffer.active.viewportY)?.translateToString(true);
  a.scrollToLine(10);
  await frame();
  expect(first()).toBe('entry-9');
  const surface = document.querySelector<HTMLElement>('.terminal-surface');
  if (!surface || !a.element) throw new Error('缺少可见终端');
  Object.defineProperties(surface, { clientWidth: { value: 500 }, clientHeight: { value: 260 } });
  surface.style.width = '500px';
  surface.style.height = '260px';
  a.element.style.padding = '0px';
  window.dispatchEvent(new Event('resize'));
  await frame();
  await frame();
  expect(a.cols).toBeLessThan(74);
  expect(a.rows).toBeLessThan(24);
  expect(a.buffer.active.getLine(1)?.isWrapped).toBe(true);
  expect(first()).toBe('entry-9');
  expect(a.markers).toHaveLength(0);
  surface.style.height = '520px';
  surface.style.width = '700px';
  window.dispatchEvent(new Event('resize'));
  await frame();
  await frame();
  expect(first()).toBe('entry-9');
  a.scrollToTop();
  await frame();
  expect(a.buffer.active.viewportY).toBe(0);
  surface.style.height = '260px';
  window.dispatchEvent(new Event('resize'));
  await frame();
  await frame();
  expect(a.buffer.active.viewportY).toBe(0);
  a.scrollToBottom();
  await frame();
  expect(a.buffer.active.viewportY).toBe(a.buffer.active.baseY);
  surface.style.height = '390px';
  window.dispatchEvent(new Event('resize'));
  await frame();
  await frame();
  expect(a.buffer.active.viewportY).toBe(a.buffer.active.baseY);
});

it.each([1, 4])(
  '满额 20 项与 %i 个窗格共用单一输出订阅，关闭工作区时释放所有实例',
  async (count) => {
    const dispose = vi.spyOn(Terminal.prototype, 'dispose');
    for (let index = 1; index < count; index++) {
      await press(index === 2 ? 'E' : 'D', { ctrlKey: true, shiftKey: true });
      await frame();
    }
    expect(document.querySelectorAll('[data-pane-id]')).toHaveLength(count);
    await act(async () => {
      for (let index = count + 1; index < 20; index++) {
        await api.sessions.create({
          title: `terminal-${index}`,
          terminalType: 'Zsh',
          executable: '/bin/zsh',
          args: [],
          cwd: '/',
          env: {},
        });
      }
    });
    const sessions = await api.sessions.list();
    expect(sessions).toHaveLength(20);
    await act(async () => {
      for (let index = 0; index < 100; index++) {
        for (const session of sessions) {
          window.__synapseMockTerminalOutput?.(session.id, `\r\n${session.id}-${index}`);
        }
      }
    });
    expect(subscriptions).toBe(1);
    expect(document.querySelectorAll('.xterm')).toHaveLength(count);
    await selectTab(19);
    const last = terminal('mock-session-20');
    await vi.waitFor(() => {
      const buffer = last.buffer.active;
      expect(buffer.getLine(buffer.baseY + buffer.cursorY)?.translateToString(true)).toBe(
        'mock-session-20-99',
      );
    });
    await act(async () => root.render(null));
    expect(subscriptions).toBe(0);
    expect(dispose).toHaveBeenCalledTimes(20);
    expect(new Set(dispose.mock.contexts).size).toBe(20);
  },
);

function delayedFont() {
  let release!: () => void;
  let fail!: () => void;
  const ready = new Promise<void>((resolve, reject) => {
    release = resolve;
    fail = () => reject(new Error('字体不可用'));
  });
  const load = vi.fn(() => ready);
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { check: () => false, load },
  });
  return { release, fail, load };
}

function sizeSurface(): HTMLElement {
  const surface = document.querySelector<HTMLElement>('.terminal-surface');
  if (!surface) throw new Error('缺少终端容器');
  Object.defineProperties(surface, { clientWidth: { value: 828 }, clientHeight: { value: 580 } });
  surface.style.width = '828px';
  surface.style.height = '580px';
  const style = document.createElement('style');
  style.textContent = '.xterm { padding: 0px; }';
  surface.append(style);
  return surface;
}

it('重开工作区等待字体就绪后只发送最终字格，实时输出、查找和后续缩放正常', async () => {
  await act(async () => root.render(null));
  const font = delayedFont();
  const resize = vi.spyOn(api.terminal, 'resize');
  await act(async () => root.render(<App />));
  const surface = sizeSurface();
  window.__synapseMockTerminalOutput?.('session-1', 'early-output');
  await frame();
  await frame();
  expect(resize).not.toHaveBeenCalled();
  expect(font.load).toHaveBeenCalledWith(expect.stringContaining('JetBrains Mono'), 'W');
  await press('f', { ctrlKey: true });
  await searchFor('early-output');
  glyphHeight = 18;
  await act(async () => font.release());
  await frame();
  await frame();
  expect(resize).toHaveBeenCalledTimes(1);
  expect(resize.mock.calls[0]?.[2]).toBe(20);
  expect(document.activeElement?.closest('[role="search"]')).toBeTruthy();
  await vi.waitFor(() =>
    expect(document.querySelector('.terminal-search-count')?.textContent).toBe('1/1'),
  );
  surface.style.height = '290px';
  window.dispatchEvent(new Event('resize'));
  await frame();
  expect(resize).toHaveBeenCalledTimes(2);
  expect(resize.mock.calls[1]?.[2]).toBe(10);
});

it('字体加载失败时使用回退字格，隐藏和卸载后的通知不再触发旧尺寸', async () => {
  await act(async () => root.render(null));
  const font = delayedFont();
  const resize = vi.spyOn(api.terminal, 'resize');
  await act(async () => root.render(<App />));
  sizeSurface();
  await selectTab(1);
  sizeSurface();
  tabs()[1]?.focus();
  await act(async () => font.fail());
  await frame();
  expect(resize).toHaveBeenCalledTimes(1);
  expect(resize.mock.calls[0]?.[0]).toBe('session-2');
  expect(document.activeElement === tabs()[1]).toBe(true);
  await act(async () => root.render(null));
  const pending = delayedFont();
  await act(async () => root.render(<App />));
  sizeSurface();
  await act(async () => root.render(null));
  await act(async () => pending.release());
  await frame();
  expect(resize).toHaveBeenCalledTimes(1);
});
