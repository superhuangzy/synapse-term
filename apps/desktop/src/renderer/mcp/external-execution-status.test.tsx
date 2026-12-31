import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import { ExternalExecutionStatus } from './external-execution-status.js';

const execution = {
  sessionId: 'session-1',
  transactionId: 'transaction-1',
  command: 'npm run build -- --profile production --very-long-argument',
  source: 'MCP 外部客户端',
  phase: 'started' as const,
};

describe('ExternalExecutionStatus', () => {
  it('shows a command summary, source, and accessible full command while started', () => {
    const markup = renderToStaticMarkup(<ExternalExecutionStatus execution={execution} />);

    expect(markup).toContain('外部执行中');
    expect(markup).toContain('来源：MCP 外部客户端');
    expect(markup).toContain('npm run build -- --profile production --very-long-argument');
    expect(markup).toContain('data-testid="external-execution-banner"');
    expect(markup).toContain('title="npm run build -- --profile production --very-long-argument"');
  });

  it('exposes the full command and its source for keyboard and pointer inspection', () => {
    const markup = renderToStaticMarkup(<ExternalExecutionStatus execution={execution} />);
    expect(markup).toContain(`title="来源：${execution.source}"`);
    expect(markup).toContain(`aria-description="来源：${execution.source}"`);
    expect(markup).toMatch(/<code [^>]*tabindex="0"/i);
    expect(markup).toContain(`aria-label="外部执行命令：${execution.command}"`);
  });

  it('does not render after the execution finishes', () => {
    const markup = renderToStaticMarkup(
      <ExternalExecutionStatus execution={{ ...execution, phase: 'finished' }} />,
    );

    expect(markup).toBe('');
  });

  it('中断失败原因可单独聚焦，命令原文保持独立，结束后仅保留提示', () => {
    const interruptError = '等待终端写入超时';
    const markup = renderToStaticMarkup(
      <ExternalExecutionStatus execution={execution} interruptError={interruptError} />,
    );
    expect(markup).toMatch(
      /<span [^>]*role="alert"[^>]*tabindex="0"[^>]*>中断未确认：等待终端写入超时<\/span>/i,
    );
    expect(markup).toContain('>' + execution.command + '</code>');
    expect(markup).not.toContain('中断外部执行');
    const finished = renderToStaticMarkup(
      <ExternalExecutionStatus
        execution={{ ...execution, phase: 'finished' }}
        interruptError={interruptError}
      />,
    );
    expect(finished).toContain('中断未确认：等待终端写入超时');
    expect(finished).not.toContain(execution.command);
    expect(finished).not.toContain('<button');
  });

  it('renders an interrupt control when onInterrupt is provided', () => {
    const markup = renderToStaticMarkup(
      <ExternalExecutionStatus execution={execution} onInterrupt={() => undefined} />,
    );

    expect(markup).toContain('中断外部执行');
    expect(markup).toContain('中断');
  });
});
