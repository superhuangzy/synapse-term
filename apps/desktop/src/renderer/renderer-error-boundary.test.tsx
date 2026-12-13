import type { ErrorInfo, ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { RendererErrorBoundary } from './renderer-error-boundary.js';

describe('RendererErrorBoundary', () => {
  it('派生恢复状态并保留原始错误', () => {
    const error = new Error('工作区渲染失败');
    expect(RendererErrorBoundary.getDerivedStateFromError(error).error).toBe(error);

    const wrapped = RendererErrorBoundary.getDerivedStateFromError('非 Error 抛出');
    expect(wrapped.error).toBeInstanceOf(Error);
    expect(wrapped.error?.message).toBe('非 Error 抛出');
  });

  it('错误状态下渲染恢复界面与重新加载按钮', () => {
    const boundary = new RendererErrorBoundary({ children: null });
    boundary.state = RendererErrorBoundary.getDerivedStateFromError(new Error('工作区渲染失败'));

    const markup = renderToStaticMarkup(boundary.render() as ReactElement);

    expect(markup).toContain('界面出现异常');
    expect(markup).toContain('工作区渲染失败');
    expect(markup).toContain('重新加载');
    expect(markup).toContain('终端会话仍在后台运行');
  });

  it('记录捕获到的错误', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const boundary = new RendererErrorBoundary({ children: null });
    const error = new Error('boom');
    const info = { componentStack: '\n    at Boom' } as ErrorInfo;

    boundary.componentDidCatch(error, info);

    expect(spy).toHaveBeenCalledWith('[renderer] 渲染异常', error, info.componentStack);
    spy.mockRestore();
  });

  it('正常状态直接渲染子节点', () => {
    const markup = renderToStaticMarkup(
      <RendererErrorBoundary>
        <div>workspace-ok</div>
      </RendererErrorBoundary>,
    );

    expect(markup).toContain('workspace-ok');
    expect(markup).not.toContain('界面出现异常');
  });
});
