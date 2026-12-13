import { Component, type JSX, type ReactNode } from 'react';

export interface RendererErrorBoundaryProps {
  children?: ReactNode;
  /** 测试或嵌入场景可覆盖重新加载动作；默认由 Renderer 重新加载当前页面。 */
  onReload?: (() => void) | undefined;
}

interface RendererErrorBoundaryState {
  error: Error | undefined;
}

/**
 * Renderer 顶层错误边界：只捕获子树在渲染与生命周期中抛出的异常。
 * 事件处理器与异步回调的异常仍由调用方自行处理。
 */
export class RendererErrorBoundary extends Component<
  RendererErrorBoundaryProps,
  RendererErrorBoundaryState
> {
  override state: RendererErrorBoundaryState = { error: undefined };

  static getDerivedStateFromError(error: unknown): RendererErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: Error, info: { componentStack?: string | null }): void {
    // 只记录错误与组件栈；不把终端输出或凭据带进日志。
    console.error('[renderer] 渲染异常', error, info.componentStack);
  }

  private readonly reload = (): void => {
    if (this.props.onReload !== undefined) {
      this.props.onReload();
      return;
    }
    window.location.reload();
  };

  override render(): ReactNode {
    const { error } = this.state;
    if (error === undefined) return this.props.children;
    return <RendererRecoveryScreen error={error} onReload={this.reload} />;
  }
}

export function RendererRecoveryScreen({
  error,
  onReload,
}: {
  error: Error;
  onReload: () => void;
}): JSX.Element {
  return (
    <div
      role="alert"
      style={{
        display: 'flex',
        height: '100%',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '16px',
        padding: '24px',
        background: 'var(--background)',
        color: 'var(--foreground)',
        textAlign: 'center',
      }}
    >
      <h1 style={{ fontSize: '18px', fontWeight: 600, margin: 0 }}>界面出现异常</h1>
      <p
        style={{
          maxWidth: '440px',
          margin: 0,
          color: 'var(--muted-foreground)',
          fontSize: '13px',
          lineHeight: 1.6,
        }}
      >
        终端会话仍在后台运行。点击“重新加载”重建界面并重新订阅会话输出。
      </p>
      <pre
        style={{
          maxWidth: '100%',
          maxHeight: '160px',
          margin: 0,
          overflow: 'auto',
          border: '1px solid var(--border)',
          borderRadius: '8px',
          padding: '8px 12px',
          fontSize: '12px',
          textAlign: 'left',
          whiteSpace: 'pre-wrap',
        }}
      >
        {error.message || error.name}
      </pre>
      <button
        type="button"
        onClick={onReload}
        style={{
          borderRadius: '8px',
          border: 'none',
          padding: '8px 16px',
          background: 'var(--primary)',
          color: 'var(--primary-foreground)',
          fontSize: '13px',
          fontWeight: 600,
        }}
      >
        重新加载
      </button>
    </div>
  );
}
