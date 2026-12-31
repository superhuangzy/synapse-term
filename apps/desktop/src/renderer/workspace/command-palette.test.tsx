// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CommandPalette } from './command-palette.js';
import type { CommandPaletteItem } from './command-palette-items.js';

const newSession: CommandPaletteItem = {
  enabled: true,
  id: 'new-session',
  keywords: ['新建', 'create'],
  label: '新建会话',
  run: vi.fn(),
  shortcut: 'Ctrl+T',
};

const searchTerminal: CommandPaletteItem = {
  enabled: true,
  id: 'search-terminal',
  keywords: ['搜索', 'search'],
  label: '搜索终端',
  run: vi.fn(),
  shortcut: 'Ctrl+F',
};

const closeSession: CommandPaletteItem = {
  disabledReason: '当前没有活动 Session',
  enabled: false,
  id: 'close-session',
  keywords: ['关闭', 'close'],
  label: '关闭当前会话',
  run: vi.fn(),
  shortcut: 'Ctrl+W',
};

const items = [newSession, searchTerminal, closeSession];

let root: Root | undefined;
let container: HTMLDivElement;
let onClose: ReturnType<typeof vi.fn>;
let onRun: ReturnType<typeof vi.fn>;

function query<T extends HTMLElement>(selector: string): T | null {
  return container.querySelector<T>(selector);
}

function queryAll<T extends HTMLElement>(selector: string): T[] {
  return [...container.querySelectorAll<T>(selector)];
}

function input(): HTMLInputElement {
  const element = query<HTMLInputElement>('input[role="combobox"]');
  if (element === null) throw new Error('命令面板搜索框不存在');
  return element;
}

function options(): HTMLElement[] {
  return queryAll('[role="option"]');
}

async function press(key: string): Promise<void> {
  await act(async () => {
    input().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
}

async function typeInto(value: string): Promise<void> {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (setter === undefined) throw new Error('无法设置输入框值');
  await act(async () => {
    setter.call(input(), value);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function render(paletteItems: CommandPaletteItem[] = items): Promise<void> {
  await act(async () => {
    root?.render(
      <CommandPalette
        items={paletteItems}
        onClose={onClose as unknown as () => void}
        onRun={onRun as unknown as (item: CommandPaletteItem) => void}
      />,
    );
  });
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Element.prototype.scrollIntoView = vi.fn();
  onClose = vi.fn();
  onRun = vi.fn();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await render();
});

afterEach(async () => {
  if (root !== undefined) {
    await act(async () => {
      root?.unmount();
    });
    root = undefined;
  }
  container.remove();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('CommandPalette', () => {
  it('渲染 combobox 与 listbox 并自动聚焦搜索框', () => {
    expect(input().getAttribute('aria-controls')).toBe('command-palette-listbox');
    expect(query('[role="listbox"]')?.id).toBe('command-palette-listbox');
    expect(options()).toHaveLength(3);
    expect(document.activeElement).toBe(input());
    expect(options()[0]?.getAttribute('aria-selected')).toBe('true');
    expect(input().getAttribute('aria-activedescendant')).toBe(options()[0]?.id);
  });

  it('按标题过滤并保持键盘选择有效', async () => {
    await typeInto('搜索');
    expect(options()).toHaveLength(1);
    expect(options()[0]?.textContent).toContain('搜索终端');
    expect(options()[0]?.getAttribute('aria-selected')).toBe('true');
  });

  it('按关键词过滤（大小写不敏感）', async () => {
    await typeInto('CLOSE');
    expect(options()).toHaveLength(1);
    expect(options()[0]?.textContent).toContain('关闭当前会话');
  });

  it('方向键移动选择并滚动保持可见', async () => {
    await press('ArrowDown');
    expect(options()[1]?.getAttribute('aria-selected')).toBe('true');
    expect(input().getAttribute('aria-activedescendant')).toBe(options()[1]?.id);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();

    await press('ArrowUp');
    expect(options()[0]?.getAttribute('aria-selected')).toBe('true');

    await press('ArrowUp');
    expect(options()[2]?.getAttribute('aria-selected')).toBe('true');
  });

  it('Enter 执行当前选中的命令', async () => {
    await press('ArrowDown');
    expect(container.textContent).toContain('Enter 执行');
    await press('Enter');
    expect(onRun).toHaveBeenCalledTimes(1);
    expect(onRun).toHaveBeenCalledWith(searchTerminal);
  });

  it('Escape 关闭面板', async () => {
    await press('Escape');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('空结果显示空状态且 Enter 不执行命令', async () => {
    await typeInto('不存在的命令');
    expect(options()).toHaveLength(0);
    expect(container.textContent).toContain('没有匹配的命令');
    expect(container.textContent).not.toContain('Enter 执行');
    await press('Enter');
    expect(onRun).not.toHaveBeenCalled();

    await typeInto('搜索');
    expect(container.textContent).toContain('Enter 执行');
  });

  it('禁用命令显示原因且 Enter 不执行', async () => {
    await typeInto('关闭');
    expect(options()).toHaveLength(1);
    expect(options()[0]?.getAttribute('aria-disabled')).toBe('true');
    expect(options()[0]?.textContent).toContain('当前没有活动 Session');
    expect(container.textContent).not.toContain('Enter 执行');
    await press('Enter');
    expect(onRun).not.toHaveBeenCalled();
  });

  it('显示快捷键提示', () => {
    const text = options().map((option) => option.textContent ?? '');
    expect(text.some((value) => value.includes('Ctrl+F'))).toBe(true);
  });
});
