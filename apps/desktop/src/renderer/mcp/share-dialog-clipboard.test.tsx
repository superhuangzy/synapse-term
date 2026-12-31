// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ShareDialog } from './share-dialog.js';

let root: Root;
let props: ComponentProps<typeof ShareDialog>;
const labels = ['复制共享提示词块', '仅复制裸 ID'] as const;
const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.body.appendChild(document.createElement('div')));
  props = {
    mcpStatus: { running: false },
    onClose: vi.fn(),
    sessionId: 'session-1',
    terminalType: 'Git Bash',
    title: '系统监控',
  };
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard);
  else Reflect.deleteProperty(navigator, 'clipboard');
});

function buttonWithText(text: string): HTMLButtonElement {
  const button = [...document.querySelectorAll('button')].find((button) =>
    button.textContent?.includes(text),
  );
  if (!button) throw new Error('找不到复制按钮');
  return button;
}

function installClipboard(writeText: ((value: string) => Promise<void>) | undefined): void {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: writeText ? { writeText } : undefined,
  });
}

async function renderDialog(patch: Partial<typeof props> = {}): Promise<void> {
  props = { ...props, ...patch };
  await act(async () => root.render(<ShareDialog {...props} />));
}

function createDeferred() {
  let resolve!: () => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<void>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
}

it.each(labels)('%s 在请求结算前阻止同一控件重复复制并显示忙碌状态', async (label) => {
  vi.useFakeTimers();
  const pending = createDeferred();
  const writeText = vi.fn(() => pending.promise);
  installClipboard(writeText);
  await renderDialog();
  const button = buttonWithText(label);
  await act(async () => {
    button.click();
    button.click();
  });
  expect(writeText).toHaveBeenCalledOnce();
  expect(writeText).toHaveBeenCalledWith(
    label === labels[0] ? document.querySelector('pre')?.textContent : props.sessionId,
  );
  expect(button.disabled).toBe(true);
  expect(button.getAttribute('aria-busy')).toBe('true');
  expect(button.textContent).toContain('复制中');
  await act(async () => pending.resolve());
  expect(button.disabled).toBe(false);
  expect(button.textContent).toContain('已复制');
  await act(async () => vi.advanceTimersByTime(1_800));
  expect(button.textContent).toContain(label);
});

it.each(
  labels.flatMap((label) => ['missing', 'throw', 'reject'].map((failure) => ({ label, failure }))),
)('$label 在 $failure 后清除旧成功并显示可重试的静态错误', async ({ label, failure }) => {
  const writeText = vi.fn<(value: string) => Promise<void>>().mockResolvedValue(undefined);
  installClipboard(writeText);
  await renderDialog();
  const button = buttonWithText(label);
  await act(async () => button.click());
  expect(button.textContent).toContain('已复制');
  const copiedValue = writeText.mock.calls[0]?.[0];
  expect(copiedValue).toBeTypeOf('string');
  const unexpectedError = `内部剪贴板异常：${copiedValue}`.repeat(20);
  installClipboard(
    failure === 'missing'
      ? undefined
      : failure === 'throw'
        ? () => {
            throw new Error(unexpectedError);
          }
        : () => Promise.reject(new Error(unexpectedError)),
  );
  await act(async () => button.click());
  expect(button.disabled).toBe(false);
  expect(button.textContent).toContain(label);
  expect(document.querySelector('[role=alert]')?.textContent).toContain('请重试');
  expect(document.querySelector('[role=alert]')?.textContent).not.toContain(copiedValue);
  expect(document.querySelector('[role=alert]')?.textContent?.includes(unexpectedError)).toBe(
    false,
  );
  const retry = createDeferred();
  installClipboard(() => retry.promise);
  await act(async () => button.click());
  expect(document.querySelector('[role=alert]')).toBeNull();
  expect(button.disabled).toBe(true);
  await act(async () => retry.resolve());
  expect(button.textContent).toContain('已复制');
});

it.each([
  { title: '切换 Session', patch: { sessionId: 'session-2' } },
  { title: '修改 Share Text', patch: { title: '新的名称' } },
  { title: '修改 Shell 提示', patch: { terminalType: 'PowerShell' } },
  { title: '切换服务状态', patch: { mcpStatus: { running: true, port: 4_739 } } },
  { title: '切换端口', patch: { mcpStatus: { running: false, port: 5_123 } } },
])('$title 后旧复制保持单请求直到结算，并且不标记当前值', async ({ patch }) => {
  const pending = createDeferred();
  const writeText = vi.fn(() => pending.promise);
  installClipboard(writeText);
  await renderDialog();
  const button = buttonWithText(labels[0]);
  await act(async () => button.click());
  await renderDialog(patch);
  await act(async () => button.click());
  expect(writeText).toHaveBeenCalledOnce();
  expect(button.disabled).toBe(true);
  await act(async () => pending.resolve());
  expect(button.disabled).toBe(false);
  expect(button.textContent).toContain(labels[0]);
  expect(document.querySelector('[role=alert]')).toBeNull();
  await act(async () => button.click());
  expect(writeText).toHaveBeenCalledTimes(2);
  expect(button.textContent).toContain('已复制');
});

it('切换 Session 再返回时，旧拒绝不会带入新目标', async () => {
  const pending = createDeferred();
  installClipboard(() => pending.promise);
  await renderDialog();
  const button = buttonWithText(labels[1]);
  await act(async () => button.click());
  await renderDialog({ sessionId: 'session-2' });
  await renderDialog({ sessionId: 'session-1' });
  await act(async () => pending.reject(new Error('旧请求失败')));
  expect(button.disabled).toBe(false);
  expect(button.textContent).toContain(labels[1]);
  expect(document.querySelector('[role=alert]')).toBeNull();
});

it('两种复制可以独立进行，倒序结算保留各自的成功反馈', async () => {
  const first = createDeferred();
  const second = createDeferred();
  const writeText = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  installClipboard(writeText);
  await renderDialog();
  const share = buttonWithText(labels[0]);
  const id = buttonWithText(labels[1]);
  await act(async () => share.click());
  expect(id.disabled).toBe(false);
  await act(async () => id.click());
  await act(async () => second.resolve());
  expect(id.textContent).toContain('已复制');
  expect(share.disabled).toBe(true);
  await act(async () => first.resolve());
  expect(share.textContent).toContain('已复制');
  expect(id.textContent).toContain('已复制');
});

it('前次成功的计时器不会清除后次等待或后次成功', async () => {
  vi.useFakeTimers();
  const pending = createDeferred();
  installClipboard(vi.fn().mockResolvedValueOnce(undefined).mockReturnValueOnce(pending.promise));
  await renderDialog();
  const button = buttonWithText(labels[0]);
  await act(async () => button.click());
  await act(async () => vi.advanceTimersByTime(1_000));
  await act(async () => button.click());
  expect(button.textContent?.includes('已复制')).toBe(false);
  await act(async () => vi.advanceTimersByTime(1_000));
  expect(button.disabled).toBe(true);
  expect(button.textContent).toContain('复制中');
  await act(async () => pending.resolve());
  await act(async () => vi.advanceTimersByTime(1_799));
  expect(button.textContent).toContain('已复制');
  await act(async () => vi.advanceTimersByTime(1));
  expect(button.textContent).toContain(labels[0]);
});

it('关闭窗口再打开后，旧完成和计时器不会标记新窗口', async () => {
  const pending = createDeferred();
  installClipboard(() => pending.promise);
  await renderDialog();
  await act(async () => buttonWithText(labels[0]).click());
  await act(async () => root.render(null));
  await renderDialog();
  await act(async () => pending.resolve());
  expect(buttonWithText(labels[0]).disabled).toBe(false);
  expect(document.querySelector('[role=alert]')).toBeNull();
});
