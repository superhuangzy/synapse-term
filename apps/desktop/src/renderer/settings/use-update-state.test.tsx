// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { UpdateApi, UpdateState } from '../../shared/update-contracts.js';
import { createMockUpdates } from './mock-updates.js';
import { useHasUpdate, useUpdateState } from './use-update-state.js';

let container: HTMLDivElement;
let root: Root;
let api: UpdateApi;
let available: UpdateState;
let emit: (state: UpdateState) => void;
let unsubscribe = vi.fn<() => void>();

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  api = createMockUpdates('available', () => [], vi.fn());
  available = { ...(await api.getState()), currentVersion: '1.0.0' };
  unsubscribe = vi.fn<() => void>();
  vi.spyOn(api, 'onChanged').mockImplementation((listener) => {
    emit = listener;
    return unsubscribe;
  });
  for (const method of [
    'check',
    'download',
    'cancel',
    'getInstallImpact',
    'install',
    'setAutomaticChecks',
  ] as const) {
    vi.spyOn(api, method);
  }
});

afterEach(async () => {
  await act(async () => root.unmount());
  for (const method of [
    'check',
    'download',
    'cancel',
    'getInstallImpact',
    'install',
    'setAutomaticChecks',
  ] as const) {
    expect(api[method]).not.toHaveBeenCalled();
  }
  container.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function deferredRead() {
  let resolve!: (state: UpdateState) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<UpdateState>((accept, decline) => {
    resolve = accept;
    reject = decline;
  });
  return { promise, resolve, reject };
}

function Reader({ updates = api, name = 'first' }: { updates?: UpdateApi; name?: string }) {
  const { state, error, retry } = useUpdateState(updates);
  return (
    <section data-reader={name}>
      <output>{state ? state.currentVersion : (error ?? '正在读取')}</output>
      <button onClick={() => void retry()} type="button">
        重试
      </button>
    </section>
  );
}

function Indicator() {
  const hasUpdate = useHasUpdate(api);
  return <output data-indicator>{hasUpdate ? '有更新' : '无更新'}</output>;
}

function text(name = 'first'): string | null | undefined {
  return container.querySelector(`[data-reader="${name}"] output`)?.textContent;
}

function retry(name = 'first'): void {
  container.querySelector<HTMLButtonElement>(`[data-reader="${name}"] button`)!.click();
}

describe('共享更新状态订阅', () => {
  it('多个读取方同步等待与失败，并合并同一轮的重复重试', async () => {
    const pending = deferredRead();
    const getState = vi
      .spyOn(api, 'getState')
      .mockRejectedValueOnce(new Error('首次读取失败'))
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce(available);
    await act(async () =>
      root.render(
        <>
          <Reader />
          <Reader name="second" />
          <Indicator />
        </>,
      ),
    );
    expect(getState).toHaveBeenCalledTimes(1);
    expect(text()).toBe('无法读取更新状态');
    expect(text('second')).toBe('无法读取更新状态');
    await act(async () => {
      retry();
      retry('second');
      retry();
    });
    expect(getState).toHaveBeenCalledTimes(2);
    expect(text()).toBe('正在读取');
    expect(text('second')).toBe('正在读取');
    await act(async () => pending.reject(new Error('再次读取失败')));
    expect(text()).toBe('无法读取更新状态');
    expect(text('second')).toBe('无法读取更新状态');
    await act(async () => retry('second'));
    expect(getState).toHaveBeenCalledTimes(3);
    expect(text()).toBe('1.0.0');
    expect(text('second')).toBe('1.0.0');
    expect(container.querySelector('[data-indicator]')?.textContent).toBe('有更新');
  });

  it('同步抛错及异步拒绝后都能再次显式读取', async () => {
    const getState = vi
      .spyOn(api, 'getState')
      .mockImplementationOnce(() => {
        throw new Error('同步读取失败');
      })
      .mockRejectedValueOnce(new Error('异步读取失败'))
      .mockResolvedValueOnce(available);
    await act(async () => root.render(<Reader />));
    expect(text()).toBe('无法读取更新状态');
    await act(async () => retry());
    expect(text()).toBe('无法读取更新状态');
    await act(async () => retry());
    expect(getState).toHaveBeenCalledTimes(3);
    expect(text()).toBe('1.0.0');
  });

  it.each([
    ['首次读取', false, 'resolve'],
    ['首次读取', false, 'reject'],
    ['重试读取', true, 'resolve'],
    ['重试读取', true, 'reject'],
  ] as const)('%s晚到的 %s 结果保留较新的事件状态（%s）', async (_label, isRetry, outcome) => {
    const pending = deferredRead();
    const getState = vi.spyOn(api, 'getState').mockReturnValue(pending.promise);
    if (isRetry) getState.mockRejectedValueOnce(new Error('首次读取失败'));
    await act(async () => root.render(<Reader />));
    if (isRetry) await act(async () => retry());
    expect(text()).toBe('正在读取');
    await act(async () => emit(available));
    expect(text()).toBe('1.0.0');
    await act(async () => {
      if (outcome === 'resolve') pending.resolve({ ...available, currentVersion: '0.9.0' });
      else pending.reject(new Error('旧读取拒绝'));
    });
    expect(text()).toBe('1.0.0');
    expect(getState).toHaveBeenCalledTimes(isRetry ? 2 : 1);
  });

  it.each(['resolve', 'reject'] as const)(
    '最后退订使旧读取的 %s 与旧订阅事件失效，并保留新请求的等待',
    async (outcome) => {
      const previous = deferredRead();
      const current = deferredRead();
      const getState = vi
        .spyOn(api, 'getState')
        .mockReturnValueOnce(previous.promise)
        .mockReturnValueOnce(current.promise);
      await act(async () => root.render(<Reader />));
      const oldEvent = emit;
      await act(async () => root.render(null));
      expect(unsubscribe).toHaveBeenCalledTimes(1);
      await act(async () => root.render(<Reader />));
      expect(text()).toBe('正在读取');
      await act(async () => {
        oldEvent(available);
        if (outcome === 'resolve') previous.resolve(available);
        else previous.reject(new Error('已退订的读取拒绝'));
      });
      expect(text()).toBe('正在读取');
      await act(async () => retry());
      expect(getState).toHaveBeenCalledTimes(2);
      await act(async () => current.resolve({ ...available, currentVersion: '2.0.0' }));
      expect(text()).toBe('2.0.0');
    },
  );

  it('订阅时同步到达的事件可直接提供有效状态', async () => {
    vi.mocked(api.onChanged).mockImplementation((listener) => {
      listener(available);
      return unsubscribe;
    });
    const getState = vi.spyOn(api, 'getState').mockResolvedValue({
      ...available,
      currentVersion: '0.9.0',
    });
    await act(async () => root.render(<Reader />));
    expect(text()).toBe('1.0.0');
    expect(getState).not.toHaveBeenCalled();
  });

  it.each(['resolve', 'reject'] as const)(
    'StrictMode 双挂载的旧读取 %s 不覆盖当前状态',
    async (outcome) => {
      const previous = deferredRead();
      const getState = vi
        .spyOn(api, 'getState')
        .mockReturnValueOnce(previous.promise)
        .mockResolvedValueOnce(available);
      await act(async () =>
        root.render(
          <StrictMode>
            <Reader />
          </StrictMode>,
        ),
      );
      expect(getState).toHaveBeenCalledTimes(2);
      expect(text()).toBe('1.0.0');
      await act(async () => {
        if (outcome === 'resolve') previous.resolve({ ...available, currentVersion: '0.9.0' });
        else previous.reject(new Error('StrictMode 旧读取拒绝'));
      });
      expect(text()).toBe('1.0.0');
    },
  );

  it('StrictMode 两次首次失败后可从同一订阅显式恢复', async () => {
    const getState = vi
      .spyOn(api, 'getState')
      .mockRejectedValueOnce(new Error('首次读取失败'))
      .mockRejectedValueOnce(new Error('重新挂载读取失败'))
      .mockResolvedValueOnce(available);
    await act(async () =>
      root.render(
        <StrictMode>
          <Reader />
        </StrictMode>,
      ),
    );
    expect(text()).toBe('无法读取更新状态');
    await act(async () => retry());
    expect(getState).toHaveBeenCalledTimes(3);
    expect(text()).toBe('1.0.0');
  });

  it('切换 UpdateApi 后只显示新 API 的状态', async () => {
    const previous = deferredRead();
    vi.spyOn(api, 'getState').mockReturnValue(previous.promise);
    const replacement = {
      ...api,
      getState: vi.fn(async () => ({ ...available, currentVersion: '2.0.0' })),
      onChanged: vi.fn(() => vi.fn()),
    };
    await act(async () => root.render(<Reader />));
    await act(async () => root.render(<Reader updates={replacement} />));
    expect(text()).toBe('2.0.0');
    await act(async () => previous.resolve(available));
    expect(text()).toBe('2.0.0');
    expect(replacement.getState).toHaveBeenCalledTimes(1);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
