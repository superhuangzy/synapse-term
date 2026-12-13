import { afterEach, describe, expect, it, vi } from 'vitest';

import { runBoundedShutdown } from './bounded-shutdown.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('runBoundedShutdown', () => {
  it('全部结算后报告完成，并记录失败项', async () => {
    const failure = new Error('MCP 端点停止失败');

    const report = await runBoundedShutdown(
      [
        {
          name: 'mcp',
          run: async () => {
            throw failure;
          },
        },
        { name: 'sessions', run: async () => undefined },
      ],
      1_000,
    );

    expect(report.completed).toBe(true);
    expect(report.failures).toEqual([{ name: 'mcp', reason: failure }]);
    expect(report.unfinished).toEqual([]);
  });

  it('清理永不结束时在固定上限内返回并列出未完成项', async () => {
    vi.useFakeTimers();
    let resolveSessions: (() => void) | undefined;
    const sessions = new Promise<void>((resolve) => {
      resolveSessions = resolve;
    });

    const pending = runBoundedShutdown(
      [
        { name: 'updates', run: () => new Promise<void>(() => undefined) },
        { name: 'sessions', run: () => sessions },
      ],
      5_000,
    );
    await vi.advanceTimersByTimeAsync(5_000);
    const report = await pending;

    expect(report).toEqual({
      completed: false,
      failures: [],
      unfinished: ['updates', 'sessions'],
    });
    resolveSessions?.();
  });

  it('正常完成时清除超时计时器', async () => {
    vi.useFakeTimers();

    const report = await runBoundedShutdown(
      [{ name: 'updates', run: async () => undefined }],
      5_000,
    );

    expect(report.completed).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});
