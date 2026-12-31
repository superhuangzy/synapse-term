import { Search } from 'lucide-react';
import { useEffect, useMemo, useState, type JSX, type KeyboardEvent } from 'react';

import { cycleDialogFocus } from '../feedback/dialog-navigation.js';
import { filterCommandPaletteItems, type CommandPaletteItem } from './command-palette-items.js';
import { isImeKey } from './ime.js';

const LISTBOX_ID = 'command-palette-listbox';

function optionId(itemId: string): string {
  return `command-palette-option-${itemId}`;
}

/**
 * 命令面板模态层：combobox 搜索框 + listbox 命令列表。
 * 焦点留在搜索框，用 `aria-activedescendant` 表示当前选择。
 */
export function CommandPalette({
  items,
  onClose,
  onRun,
}: {
  items: readonly CommandPaletteItem[];
  onClose: () => void;
  onRun: (item: CommandPaletteItem) => void;
}): JSX.Element {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const filtered = useMemo(() => filterCommandPaletteItems(items, query), [items, query]);
  const activeItem = filtered[activeIndex];

  useEffect(() => {
    if (activeIndex < filtered.length) return;
    setActiveIndex(0);
  }, [activeIndex, filtered.length]);

  useEffect(() => {
    if (activeItem === undefined) return;
    const element = document.getElementById(optionId(activeItem.id));
    element?.scrollIntoView?.({ block: 'nearest' });
  }, [activeItem?.id]);

  const runItem = (item: CommandPaletteItem): void => {
    if (!item.enabled) return;
    onRun(item);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (isImeKey(event.nativeEvent)) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (filtered.length === 0) return;
      setActiveIndex((current) => (current + 1) % filtered.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (filtered.length === 0) return;
      setActiveIndex((current) => (current - 1 + filtered.length) % filtered.length);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (activeItem !== undefined) runItem(activeItem);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  };

  return (
    <div
      className="dialog-backdrop command-palette-backdrop"
      onMouseDown={(event) => {
        if (event.target instanceof HTMLInputElement) return;
        event.preventDefault();
        if (event.target === event.currentTarget) onClose();
      }}
      onMouseUp={(event) => {
        // Linux 在中键释放时向焦点输入框粘贴选区，仅在搜索框内保留此行为。
        if (event.button === 1 && !(event.target instanceof HTMLInputElement))
          event.preventDefault();
      }}
      role="presentation"
    >
      <section
        aria-label="命令面板"
        aria-modal="true"
        className="dialog-panel command-palette"
        role="dialog"
        onKeyDown={cycleDialogFocus}
      >
        <div className="command-palette-search">
          <Search aria-hidden="true" size={18} />
          <input
            aria-activedescendant={activeItem === undefined ? undefined : optionId(activeItem.id)}
            aria-autocomplete="list"
            aria-controls={LISTBOX_ID}
            aria-expanded="true"
            aria-label="搜索命令"
            autoFocus
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="搜索命令…"
            role="combobox"
            type="text"
            value={query}
          />
        </div>

        <ul aria-label="命令列表" className="command-palette-list" id={LISTBOX_ID} role="listbox">
          {filtered.map((item, index) => (
            <li
              aria-disabled={!item.enabled}
              aria-selected={index === activeIndex}
              className="command-palette-item"
              data-command-id={item.id}
              id={optionId(item.id)}
              key={item.id}
              onClick={() => runItem(item)}
              onMouseMove={() => setActiveIndex(index)}
              role="option"
            >
              <span className="command-palette-label">{item.label}</span>
              {item.disabledReason !== undefined && (
                <span className="command-palette-reason">{item.disabledReason}</span>
              )}
              {item.shortcut !== undefined && (
                <kbd className="command-palette-shortcut">{item.shortcut}</kbd>
              )}
            </li>
          ))}
        </ul>

        {filtered.length === 0 && (
          <p className="command-palette-empty" role="status">
            没有匹配的命令
          </p>
        )}

        <div aria-hidden="true" className="command-palette-hint">
          <span>↑↓ 选择</span>
          {activeItem?.enabled && <span>Enter 执行</span>}
          <span>Esc 关闭</span>
        </div>
      </section>
    </div>
  );
}
