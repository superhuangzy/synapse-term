import { describe, expect, it } from 'vitest';

import type { McpApprovalRequest } from '../../preload/preload-api.js';
import { clearApprovalIfCurrent } from './approval-handoff.js';

function approval(id: string): McpApprovalRequest {
  return {
    id,
    sessionId: 'session-1',
    command: `command-${id}`,
    risk: 'mutating',
    reasons: [],
  };
}

describe('审批卡片交接', () => {
  it('裁决请求 A 时若当前状态已是请求 B，条件更新保留 B', () => {
    const first = approval('a');
    const second = approval('b');

    expect(clearApprovalIfCurrent(second, first.id)).toBe(second);
    expect(clearApprovalIfCurrent(first, first.id)).toBeUndefined();
    expect(clearApprovalIfCurrent(undefined, first.id)).toBeUndefined();
  });

  it('队列中的每一项至少展示一次，前一项的裁决不会吞掉下一项', () => {
    const first = approval('a');
    const second = approval('b');
    const shown: string[] = [];

    let current: McpApprovalRequest | undefined = first;
    shown.push(current.id);

    // Main 在裁决 A 的 invoke 回复到达 Renderer 之前已推送 B。
    current = second;
    shown.push(current.id);

    // A 的 finally 清理只应影响 A；B 必须保持可见。
    current = clearApprovalIfCurrent(current, first.id);
    expect(current).toBe(second);

    // 裁决 B 后清空，重复清理保持幂等。
    current = clearApprovalIfCurrent(current, second.id);
    current = clearApprovalIfCurrent(current, second.id);
    expect(current).toBeUndefined();
    expect(shown).toEqual(['a', 'b']);
  });
});
