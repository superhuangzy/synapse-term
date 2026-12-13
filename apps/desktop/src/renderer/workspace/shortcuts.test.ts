import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { WORKSPACE_SHORTCUTS } from './shortcuts.js';

const shortcutsDocument = readFileSync(
  new URL('../../../../../docs/reference/shortcuts.md', import.meta.url),
  'utf8',
);

describe('快捷键文档一致性', () => {
  it('docs/reference/shortcuts.md 包含每个快捷键的键位', () => {
    for (const shortcut of Object.values(WORKSPACE_SHORTCUTS)) {
      expect(shortcutsDocument, `缺少 ${shortcut.id}：${shortcut.keys}`).toContain(shortcut.keys);
    }
  });

  it('快捷键标识保持唯一', () => {
    const ids = Object.values(WORKSPACE_SHORTCUTS).map((shortcut) => shortcut.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
