// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';

import { canSplitPane } from './pane-geometry.js';

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

it('拆分前检查目标窗格是否能容纳两个完整窗格与分隔条', () => {
  const pane = document.createElement('section');
  pane.dataset.paneId = 'target';
  document.body.appendChild(pane);
  const measure = vi.spyOn(pane, 'getBoundingClientRect');
  measure.mockReturnValue(new DOMRect(0, 0, 295, 368));
  expect(canSplitPane('target', 'row')).toBe(false);
  expect(canSplitPane('target', 'column')).toBe(true);
  measure.mockReturnValue(new DOMRect(0, 0, 296, 367));
  expect(canSplitPane('target', 'row')).toBe(true);
  expect(canSplitPane('target', 'column')).toBe(false);
});
