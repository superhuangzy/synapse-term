// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { McpSettingsView, type McpSettingsViewProps } from './mcp-settings-section.js';

let root: Root;
let props: McpSettingsViewProps;
const labels = ['复制连接串', '复制 Authorization 请求头', '复制 Token'] as const;
const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.body.appendChild(document.createElement('div')));
  props = {
    busy: false,
    onRegenerateToken: vi.fn(),
    onRevokeToken: vi.fn(),
    onSetMode: vi.fn(),
    onSetPort: vi.fn(),
    onToggleEnabled: vi.fn(),
    onUnshare: vi.fn(),
    onToggleShowToken: vi.fn(),
    shared: [],
    showToken: false,
    status: { running: true, port: 4_739, connectionString: 'http://127.0.0.1:4739/mcp' },
    settings: { enabled: true, approvalMode: 'read_only', port: 4_739, token: 'clipboard-fixture' },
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

function copyButton(label: string): HTMLButtonElement {
  const button = document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (!button) throw new Error('找不到复制按钮');
  return button;
}

function installClipboard(writeText: ((value: string) => Promise<void>) | undefined): void {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: writeText ? { writeText } : undefined,
  });
}

async function renderSettings(patch: Partial<typeof props> = {}): Promise<void> {
  props = { ...props, ...patch };
  await act(async () => root.render(<McpSettingsView {...props} />));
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

it.each(labels)('%s 在结算前阻止同一控件重复复制并显示忙碌状态', async (label) => {
  vi.useFakeTimers();
  const pending = createDeferred();
  const writeText = vi.fn(() => pending.promise);
  installClipboard(writeText);
  await renderSettings();
  const button = copyButton(label);
  await act(async () => {
    button.click();
    button.click();
  });
  expect(writeText).toHaveBeenCalledOnce();
  expect(writeText).toHaveBeenCalledWith(
    label === labels[0]
      ? 'http://127.0.0.1:4739/mcp'
      : label === labels[1]
        ? `Authorization: Bearer ${props.settings.token}`
        : props.settings.token,
  );
  expect(button.disabled).toBe(true);
  expect(button.getAttribute('aria-busy')).toBe('true');
  expect(button.textContent).toContain('复制中');
  await act(async () => pending.resolve());
  expect(button.disabled).toBe(false);
  expect(button.title).toContain('已复制');
  await act(async () => vi.advanceTimersByTime(1_800));
  expect(button.title.includes('已复制')).toBe(false);
});

it.each(
  labels.flatMap((label) => ['missing', 'throw', 'reject'].map((failure) => ({ label, failure }))),
)('$label 在 $failure 后清除旧成功并允许明确重试', async ({ label, failure }) => {
  const writeText = vi.fn<(value: string) => Promise<void>>().mockResolvedValue(undefined);
  installClipboard(writeText);
  await renderSettings();
  const button = copyButton(label);
  await act(async () => button.click());
  expect(button.title).toContain('已复制');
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
  expect(button.title.includes('已复制')).toBe(false);
  expect(document.querySelector('[role=alert]')?.textContent).toContain('请重试');
  expect(document.querySelector('[role=alert]')?.textContent).not.toContain(copiedValue);
  expect(document.querySelector('[role=alert]')?.textContent).not.toContain(props.settings.token);
  expect(document.querySelector('[role=alert]')?.textContent?.includes(unexpectedError)).toBe(
    false,
  );
  const retry = createDeferred();
  installClipboard(() => retry.promise);
  await act(async () => button.click());
  expect(document.querySelector('[role=alert]')).toBeNull();
  expect(button.textContent).toContain('复制中');
  await act(async () => retry.resolve());
  expect(button.title).toContain('已复制');
});

const changes: Array<{
  name: string;
  update: (current: McpSettingsViewProps) => Partial<McpSettingsViewProps>;
}> = [
  {
    name: '端口',
    update: (current) => ({
      settings: { ...current.settings, port: 5_123 },
      status: { running: true, port: 5_123, connectionString: 'http://127.0.0.1:5123/mcp' },
    }),
  },
  { name: '服务状态', update: () => ({ status: { running: false } }) },
  {
    name: '服务开关',
    update: (current) => ({ settings: { ...current.settings, enabled: false } }),
  },
  {
    name: 'Token',
    update: (current) => ({
      settings: { ...current.settings, token: `${current.settings.token}-next` },
    }),
  },
  {
    name: 'Token 吊销',
    update: (current) => ({ settings: { ...current.settings, token: undefined } }),
  },
];

it.each(labels.flatMap((label) => changes.map((change) => ({ label, ...change }))))(
  '$name 变动后 $label 的旧结果不能标记当前值，结算前仍只允许一个请求',
  async ({ label, update }) => {
    const pending = createDeferred();
    const writeText = vi.fn(() => pending.promise);
    installClipboard(writeText);
    await renderSettings();
    const original = props;
    const button = copyButton(label);
    await act(async () => button.click());
    await renderSettings(update(props));
    await act(async () => button.click());
    expect(writeText).toHaveBeenCalledOnce();
    expect(button.getAttribute('aria-busy')).toBe('true');
    await act(async () => pending.resolve());
    expect(button.getAttribute('aria-busy')).toBe('false');
    expect(button.title.includes('已复制')).toBe(false);
    expect(document.querySelector('[role=alert]')).toBeNull();
    await renderSettings(original);
    await act(async () => button.click());
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(button.title).toContain('已复制');
  },
);

it.each(labels)('%s 在目标变更再返回后忽略旧拒绝', async (label) => {
  const pending = createDeferred();
  installClipboard(() => pending.promise);
  await renderSettings();
  const original = props;
  const button = copyButton(label);
  await act(async () => button.click());
  await renderSettings(changes[0]!.update(props));
  await renderSettings(original);
  await act(async () => pending.reject(new Error('旧请求失败')));
  expect(button.disabled).toBe(false);
  expect(button.title.includes('已复制')).toBe(false);
  expect(document.querySelector('[role=alert]')).toBeNull();
});

it('三个复制控件可分别等待，后发成功和先发失败互不覆盖', async () => {
  const endpoint = createDeferred();
  const header = createDeferred();
  const token = createDeferred();
  const writeText = vi
    .fn()
    .mockReturnValueOnce(endpoint.promise)
    .mockReturnValueOnce(header.promise)
    .mockReturnValueOnce(token.promise);
  installClipboard(writeText);
  await renderSettings();
  for (const label of labels) {
    expect(copyButton(label).disabled).toBe(false);
    await act(async () => copyButton(label).click());
  }
  await act(async () => token.resolve());
  await act(async () => header.resolve());
  await act(async () => endpoint.reject(new Error('早发请求失败')));
  expect(copyButton(labels[0]).title.includes('已复制')).toBe(false);
  expect(copyButton(labels[1]).title).toContain('已复制');
  expect(copyButton(labels[2]).title).toContain('已复制');
  expect(document.querySelectorAll('[role=alert]')).toHaveLength(1);
  expect(document.querySelector('[role=alert]')?.textContent).toContain('服务地址');
});

it('再次复制期间成功计时器不改变当前等待，后次成功有完整展示期限', async () => {
  vi.useFakeTimers();
  const pending = createDeferred();
  installClipboard(vi.fn().mockResolvedValueOnce(undefined).mockReturnValueOnce(pending.promise));
  await renderSettings();
  const button = copyButton(labels[2]);
  await act(async () => button.click());
  await act(async () => vi.advanceTimersByTime(1_000));
  await act(async () => button.click());
  expect(button.title.includes('已复制')).toBe(false);
  await act(async () => vi.advanceTimersByTime(1_000));
  expect(button.disabled).toBe(true);
  expect(button.textContent).toContain('复制中');
  await act(async () => pending.resolve());
  await act(async () => vi.advanceTimersByTime(1_799));
  expect(button.title).toContain('已复制');
  await act(async () => vi.advanceTimersByTime(1));
  expect(button.title.includes('已复制')).toBe(false);
});

it('切换设置分类后旧结果与计时器不会标记重新进入的控件', async () => {
  const pending = createDeferred();
  installClipboard(() => pending.promise);
  await renderSettings();
  await act(async () => copyButton(labels[0]).click());
  await act(async () => root.render(null));
  await renderSettings();
  await act(async () => pending.resolve());
  expect(copyButton(labels[0]).title.includes('已复制')).toBe(false);
  expect(document.querySelector('[role=alert]')).toBeNull();
});
