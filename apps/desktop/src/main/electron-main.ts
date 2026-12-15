import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  Notification,
  shell,
  Tray,
} from 'electron';
import { ApprovalQueue, EmbeddedMcpServer, McpController } from '@synapse-term/mcp-runtime';
import { SessionRuntime } from '@synapse-term/session-runtime';

import type { GeneralSettings, ThemeState } from '../shared/contracts.js';
import {
  DESKTOP_IPC_REQUEST_CHANNELS,
  type DesktopIpcEventChannel,
} from '../shared/desktop-ipc-channels.js';
import {
  DesktopWindowRegistry,
  createBrowserWindowOptions,
  registerWindowLifecycle,
  resolveTitleBarOverlay,
  resolveWindowBackgroundColor,
} from './electron-window.js';
import { buildApprovalNotification } from './approval-notification.js';
import { runBoundedShutdown } from './bounded-shutdown.js';
import { GeneralSettingsController } from './settings/general-settings-controller.js';
import { sanitizeGeneralSettings } from './settings/general-settings.js';
import { SessionIpcAdapter } from './session-ipc-adapter.js';
import { desktopMcpEndpointOptions } from './desktop-mcp-endpoint.js';
import { DesktopLifecycle } from './desktop-lifecycle.js';
import type { UpdateAdapter } from './updates/update-adapter.js';
import { UpdateController } from './updates/update-controller.js';
import { handleUpdateRequest } from './updates/update-ipc-adapter.js';
import { updatePreferences } from './updates/update-preferences.js';
import { MacosUpdateAdapter } from './updates/macos-update-adapter.js';
import { SparkleProcess } from './updates/sparkle-process.js';

const windows = new DesktopWindowRegistry<BrowserWindow>();
let windowControls: ReturnType<typeof registerWindowLifecycle> | undefined;
let tray: Tray | undefined;

// 退出清理的硬上限：任一清理环节挂起都不能让进程或安装程序无限等待。
const SHUTDOWN_TIMEOUT_MS = 5_000;

const userDataOverride = process.env.SYNAPSE_TERM_USER_DATA_DIR?.trim();
if (userDataOverride !== undefined && userDataOverride.length > 0) {
  app.setPath('userData', resolve(userDataOverride));
}

// 单实例锁必须在 ready 之前申请：MCP 端点、设置加载与 PTY 都发生在 ready 阶段，
// 晚申请会让第二个实例短暂绑定端口或写入同一设置文件。
const hasSingleInstanceLock = app.requestSingleInstanceLock();

// The most recently applied general settings; used to rebuild ThemeState when the
// operating system appearance changes while the theme is set to follow the system.
let appliedGeneralSettings: GeneralSettings = sanitizeGeneralSettings(undefined);

function buildThemeState(settings: GeneralSettings): ThemeState {
  return {
    mode: settings.themeMode,
    scheme: nativeTheme.shouldUseDarkColors ? 'dark' : 'light',
    customTheme: settings.customTheme,
  };
}

function syncWindowChromeScheme(scheme: 'light' | 'dark'): void {
  const background = resolveWindowBackgroundColor(scheme);
  const overlay = resolveTitleBarOverlay(scheme);
  for (const window of BrowserWindow.getAllWindows()) {
    if (window.isDestroyed()) continue;
    window.setBackgroundColor(background);
    if (process.platform === 'win32' && typeof window.setTitleBarOverlay === 'function') {
      window.setTitleBarOverlay(overlay);
    }
  }
}

function applyTheme(settings: GeneralSettings): void {
  appliedGeneralSettings = settings;
  nativeTheme.themeSource = settings.themeMode;
  const scheme = nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
  syncWindowChromeScheme(scheme);
  broadcast('theme:changed', buildThemeState(settings));
}

function resolveWindowIconPath(): string | undefined {
  const candidates = [
    join(app.getAppPath(), '../../build/icon.png'),
    join(app.getAppPath(), 'build/icon.png'),
    join(process.resourcesPath ?? '', 'icon.png'),
  ];
  return candidates.find((candidate) => candidate.length > 0 && existsSync(candidate));
}

async function createWindowsTray(): Promise<Tray | undefined> {
  let iconTray: Tray | undefined;
  try {
    // The packaged Windows executable carries the icon even without a loose PNG.
    const path = resolveWindowIconPath();
    const icon = path ? nativeImage.createFromPath(path) : await app.getFileIcon(process.execPath);
    if (icon.isEmpty()) return undefined;
    iconTray = new Tray(icon.resize({ width: 16, height: 16 }));
    iconTray.setToolTip('Synapse Term');
    iconTray.setContextMenu(
      Menu.buildFromTemplate([
        { label: '打开 Synapse Term', click: () => windowControls?.open() },
        { type: 'separator' },
        { label: '退出应用并结束所有会话', click: () => windowControls?.quit() },
      ]),
    );
    iconTray.on('click', () => windowControls?.open());
    return iconTray;
  } catch (error) {
    iconTray?.destroy();
    console.warn('[desktop-main] system tray unavailable', error);
    return undefined;
  }
}

function promptWindowClose(window: BrowserWindow): 'cancel' | 'detach' | 'quit' {
  const choice = dialog.showMessageBoxSync(window, {
    type: 'question',
    title: 'Synapse Term',
    message: '仍有终端会话正在运行或启动。',
    detail:
      '系统托盘不可用。选择后台运行后，再次启动 Synapse Term 即可继续使用运行中的会话。重新打开后仅显示新输出，不回放此前的内容。',
    buttons: ['取消', '关闭窗口并在后台继续', '退出应用并结束所有会话'],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  });
  return choice === 1 ? 'detach' : choice === 2 ? 'quit' : 'cancel';
}

function createWindow(): void {
  const directory = import.meta.dirname ?? join(app.getAppPath(), 'dist/main');
  const preloadPath = join(directory, '../preload/preload.cjs');
  const scheme = nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
  const window = windows.retain(
    new BrowserWindow(
      createBrowserWindowOptions(preloadPath, {
        platform: process.platform,
        scheme,
        icon: resolveWindowIconPath(),
      }),
    ),
  );
  window.webContents.on('render-process-gone', (_event, details) => {
    console.error('[desktop-main] renderer-gone', details);
  });
  window.on('close', (event) => {
    if (
      windowControls?.canClose(windows.size === 1, !tray || tray.isDestroyed(), () =>
        promptWindowClose(window),
      ) === false
    ) {
      event.preventDefault();
    }
  });
  window.setMenuBarVisibility(false);
  window.once('ready-to-show', () => window.show());
  window.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const target = new URL(url);
      if (target.protocol === 'https:' || target.protocol === 'http:') {
        void shell.openExternal(target.href).catch(() => undefined);
      }
    } catch {
      // Invalid and non-web URLs remain blocked inside the renderer boundary.
    }
    return { action: 'deny' };
  });
  const developmentUrl = process.env.SYNAPSE_TERM_RENDERER_URL;
  if (developmentUrl !== undefined) void window.loadURL(developmentUrl);
  else void window.loadFile(join(directory, '../renderer/index.html'));
}

function registerIpc(
  sessionIpc: SessionIpcAdapter,
  generalSettings: GeneralSettingsController,
): void {
  for (const channel of DESKTOP_IPC_REQUEST_CHANNELS.filter(
    (channel) =>
      !channel.startsWith('mcp:') &&
      !channel.startsWith('settings:') &&
      !channel.startsWith('updates:') &&
      !channel.startsWith('theme:'),
  )) {
    ipcMain.handle(channel, (event, ...argumentsValue: unknown[]) => {
      if (!isTrustedRendererEvent(event)) {
        throw new Error('Renderer IPC request is not trusted');
      }
      return sessionIpc.handle(channel, argumentsValue);
    });
  }
  ipcMain.handle('settings:get-general', async (event) => {
    if (!isTrustedRendererEvent(event)) throw new Error('Renderer IPC request is not trusted');
    return generalSettings.getSettings();
  });
  ipcMain.handle('settings:update-general', async (event, patch: unknown) => {
    if (!isTrustedRendererEvent(event)) throw new Error('Renderer IPC request is not trusted');
    return generalSettings.updateSettings(
      typeof patch === 'object' && patch !== null ? (patch as Partial<GeneralSettings>) : {},
    );
  });
  ipcMain.handle('theme:get-state', async (event) => {
    if (!isTrustedRendererEvent(event)) throw new Error('Renderer IPC request is not trusted');
    return buildThemeState(appliedGeneralSettings);
  });
}

function isTrustedRendererEvent(event: Electron.IpcMainInvokeEvent): boolean {
  if (!BrowserWindow.fromWebContents(event.sender) || event.senderFrame !== event.sender.mainFrame)
    return false;
  const url = event.senderFrame?.url;
  if (typeof url !== 'string' || url.length === 0) return false;
  try {
    const parsed = new URL(url);
    const directory = import.meta.dirname ?? join(app.getAppPath(), 'dist/main');
    const expected = new URL(
      !app.isPackaged && process.env.SYNAPSE_TERM_RENDERER_URL
        ? process.env.SYNAPSE_TERM_RENDERER_URL
        : pathToFileURL(join(directory, '../renderer/index.html')).href,
    );
    return (
      parsed.protocol === expected.protocol &&
      parsed.host === expected.host &&
      parsed.pathname === expected.pathname
    );
  } catch {
    return false;
  }
}

function notifyBackgroundApproval(payload: unknown): void {
  if (!Notification.isSupported()) return;
  const { title, body } = buildApprovalNotification(payload);
  const notification = new Notification({ title, body });
  notification.on('click', () => windowControls?.open());
  notification.show();
}

function broadcast(channel: DesktopIpcEventChannel, payload: unknown): void {
  const openWindows = BrowserWindow.getAllWindows().filter((window) => !window.isDestroyed());
  if (channel === 'mcp:approval') {
    const hasFocused = openWindows.some(
      (window) => !window.isMinimized() && window.isVisible() && window.isFocused(),
    );
    if (!hasFocused) notifyBackgroundApproval(payload);
  }
  for (const window of openWindows) {
    if (channel === 'mcp:approval') {
      if (window.isMinimized()) window.restore();
      window.show();
      window.focus();
      window.flashFrame(true);
    }

    window.webContents.send(channel, payload);
  }
}

function registerMcpIpc(controller: McpController, lifecycle: DesktopLifecycle): void {
  const handlers: Record<string, (args: readonly unknown[]) => Promise<unknown> | unknown> = {
    'mcp:get-settings': () => controller.getSettings(),
    'mcp:update-settings': (args) => controller.updateSettings(args[0] as never),
    'mcp:regenerate-token': () => controller.regenerateToken(),
    'mcp:revoke-token': () => controller.revokeToken(),
    'mcp:get-status': () => controller.getStatus(),
    'mcp:list-shared': () => controller.listShared(),
    'mcp:share-session': (args) => controller.share(String(args[0])),
    'mcp:unshare-session': (args) => controller.unshare(String(args[0])),
    'mcp:get-pending-approval': () => controller.getPendingApproval(),
    'mcp:decide-approval': (args) => controller.decideApproval(String(args[0]), args[1] as never),
  };
  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, async (event, ...argumentsValue: unknown[]) => {
      if (!isTrustedRendererEvent(event)) throw new Error('Renderer IPC request is not trusted');
      if (lifecycle.closing) throw new Error('应用正在退出');
      return await handler(argumentsValue);
    });
  }
}

async function startDesktopMain(): Promise<void> {
  app.commandLine.appendSwitch('in-process-gpu');
  app.disableHardwareAcceleration();
  await app.whenReady();
  Menu.setApplicationMenu(
    process.platform === 'darwin'
      ? Menu.buildFromTemplate([{ label: app.name, submenu: [{ role: 'quit' }] }])
      : null,
  );

  const sessionRuntime = new SessionRuntime({ version: app.getVersion() });
  const generalSettings = new GeneralSettingsController({
    settingsStoreDirectory: join(app.getPath('userData'), 'settings'),
    apply: async (settings) => {
      void sessionRuntime.setProbeEchoVisibility(settings.hideCompletionProbeEcho);
      applyTheme(settings);
    },
  });
  await generalSettings.reload().catch((error: unknown) => {
    console.error('[desktop-settings] general settings load failed', error);
  });
  const handleThemeUpdated = (): void => {
    // Re-emits when the OS appearance changes while the theme follows the system.
    syncWindowChromeScheme(nativeTheme.shouldUseDarkColors ? 'dark' : 'light');
    broadcast('theme:changed', buildThemeState(appliedGeneralSettings));
  };
  nativeTheme.on('updated', handleThemeUpdated);
  const approvalTimeoutOverride = process.env.SYNAPSE_TERM_MCP_APPROVAL_TIMEOUT_MS;
  const approvalTimeoutMs = approvalTimeoutOverride ? Number(approvalTimeoutOverride) : 60_000;
  const approvalQueue = new ApprovalQueue({
    timeoutMs:
      Number.isFinite(approvalTimeoutMs) && approvalTimeoutMs > 0 ? approvalTimeoutMs : 60_000,
  });
  const mcpController = new McpController({
    settingsStoreDirectory: join(app.getPath('userData'), 'mcp'),
    sessions: sessionRuntime.getSessionSource(),
    approvalQueue,
  });
  const lifecycle = new DesktopLifecycle({
    stopMcp: () => mcpController.stop(),
    stopSessions: () => sessionRuntime.shutdown(),
  });
  const sessionIpc = new SessionIpcAdapter(sessionRuntime, lifecycle);
  const mcpEndpoint = new EmbeddedMcpServer(desktopMcpEndpointOptions(mcpController, lifecycle));
  mcpController.setEndpoint(mcpEndpoint);
  await mcpController.reload().catch((error: unknown) => {
    console.error('[desktop-mcp] settings load failed', error);
  });
  const removeApprovalListener = approvalQueue.onRequest((request) =>
    broadcast('mcp:approval', request),
  );
  const removeApprovalClosedListener = approvalQueue.onResolution((id) =>
    broadcast('mcp:approval-closed', { id }),
  );
  const removeExecutionListener = mcpController.onExecution((event) =>
    broadcast('mcp:execution', event),
  );
  const removeSessionListener = sessionRuntime.onSessionChanged((session) =>
    broadcast('session:changed', session),
  );
  const removeOutputListener = sessionRuntime.onTerminalOutput((event) =>
    broadcast('terminal:output', event),
  );
  const preferences = updatePreferences(join(app.getPath('userData'), 'settings'));
  let adapter: UpdateAdapter | null = null;
  if (app.isPackaged && process.platform === 'win32' && process.arch === 'x64') {
    const { WindowsUpdateAdapter } = await import('./updates/windows-update-adapter.js');
    adapter = new WindowsUpdateAdapter(app.getVersion(), () =>
      dialog.showErrorBox(
        'Synapse Term 更新失败',
        '安装器启动失败。已结束的 Session 无法恢复，请重新打开应用检查版本，或从 GitHub Releases 手动下载安装。',
      ),
    );
  } else if (app.isPackaged && process.platform === 'darwin' && process.arch === 'arm64') {
    adapter = new MacosUpdateAdapter({
      currentVersion: app.getVersion(),
      cacheDirectory: join(app.getPath('userData'), 'updates'),
      native: new SparkleProcess(
        join(process.resourcesPath, '../Helpers/SynapseUpdater.app/Contents/MacOS/SynapseUpdater'),
        () => app.quit(),
      ),
    });
  }
  const updates = new UpdateController({
    currentVersion: app.getVersion(),
    adapter,
    automaticChecks: await preferences.load(),
    saveAutomaticChecks: preferences.save,
    unsupportedReason: app.isPackaged ? '当前平台或架构不支持应用内更新' : '开发模式不执行应用更新',
    getSessionIds: () => sessionIpc.getSessionIdsForInstall(),
    shutdownForInstall: () => lifecycle.shutdown(),
  });
  updates.onChanged((state) => {
    if (state.error?.stage === 'install') windowControls?.installFailed();
    broadcast('updates:changed', state);
  });
  for (const channel of DESKTOP_IPC_REQUEST_CHANNELS.filter((item) =>
    item.startsWith('updates:'),
  )) {
    ipcMain.handle(channel, (event, ...args: unknown[]) => {
      if (!isTrustedRendererEvent(event)) throw new Error('Renderer IPC request is not trusted');
      return handleUpdateRequest(updates, channel, args);
    });
  }
  registerIpc(sessionIpc, generalSettings);
  registerMcpIpc(mcpController, lifecycle);
  if (process.platform === 'win32') tray = await createWindowsTray();
  windowControls = registerWindowLifecycle(app, {
    platform: process.platform,
    lifecycle,
    findWindow: () => BrowserWindow.getAllWindows().find((win) => !win.isDestroyed()),
    create: createWindow,
    quit: () => app.quit(),
    hasActiveSession: () => sessionIpc.activeSessionIds().length > 0,
  });
  windowControls.open();

  let quitting = false;
  let cleanupComplete = false;
  app.on('before-quit', (event) => {
    if (cleanupComplete) return;
    event.preventDefault();
    if (quitting) return;
    quitting = true;
    void runBoundedShutdown(
      [
        { name: 'updates', run: () => updates.dispose() },
        { name: 'sessions', run: () => lifecycle.shutdown() },
      ],
      SHUTDOWN_TIMEOUT_MS,
    ).then((report) => {
      for (const failure of report.failures) {
        console.error('[desktop-main] shutdown failed', failure.name, failure.reason);
      }
      if (!report.completed) {
        console.error('[desktop-main] shutdown timed out', report.unfinished);
      }
      nativeTheme.removeListener('updated', handleThemeUpdated);
      removeSessionListener();
      removeOutputListener();
      removeApprovalListener();
      removeApprovalClosedListener();
      removeExecutionListener();
      tray?.destroy();
      tray = undefined;
      cleanupComplete = true;
      if (report.completed) app.quit();
      else app.exit(0);
    });
  });
}

if (!hasSingleInstanceLock) {
  // 第二个实例只退出；其 launch 由首实例的 second-instance 事件转成窗口聚焦。
  app.quit();
} else {
  void startDesktopMain().catch((error: unknown) => {
    console.error('[desktop-main] startup failed', error);
    app.exit(1);
  });
}
