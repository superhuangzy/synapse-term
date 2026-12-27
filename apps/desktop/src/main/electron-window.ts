import type { DesktopLifecycle } from './desktop-lifecycle.js';

interface WindowEvents {
  on(event: 'window-all-closed', listener: () => void): unknown;
  on(event: 'activate', listener: () => void): unknown;
  on(event: 'second-instance', listener: () => void): unknown;
}

interface WindowLifecycleOptions {
  platform: NodeJS.Platform;
  lifecycle: DesktopLifecycle;
  hasActiveSession(): boolean;
  findWindow():
    Pick<Electron.BrowserWindow, 'show' | 'focus' | 'isMinimized' | 'restore'> | undefined;
  create(): void;
  quit(): void;
}

/** Register only after startup has completed, so another launch cannot create a second initial window. */
export function registerWindowLifecycle(app: WindowEvents, options: WindowLifecycleOptions) {
  const { lifecycle } = options;
  const hasWork = (): boolean => lifecycle.creatingSession || options.hasActiveSession();
  function open(): void {
    if (lifecycle.closing) return;
    const window = options.findWindow();
    if (!window) return options.create();
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  }

  let failedInstall = false;
  let quitRequested = false;
  function quit(): void {
    if (quitRequested || (lifecycle.closing && !failedInstall)) return;
    quitRequested = true;
    options.quit();
  }

  // 安装清理已经封闭运行期，失败后只能退出，不能重新接入。
  function installFailed(): void {
    if (!lifecycle.closing) return;
    failedInstall = true;
    if (!options.findWindow()) quit();
  }

  function canClose(
    lastWindow: boolean,
    trayUnavailable: boolean,
    prompt: () => 'cancel' | 'detach' | 'quit',
  ): boolean {
    if (
      options.platform !== 'win32' ||
      !lastWindow ||
      !trayUnavailable ||
      lifecycle.closing ||
      !hasWork()
    )
      return true;
    const choice = prompt();
    if (choice === 'quit') quit();
    return choice === 'detach';
  }

  app.on('second-instance', open);
  app.on('activate', open);
  app.on('window-all-closed', () => {
    if (failedInstall || (options.platform !== 'darwin' && !lifecycle.closing && !hasWork()))
      quit();
  });
  return { open, quit, canClose, installFailed };
}

export interface TitleBarOverlayOptions {
  color: string;
  symbolColor: string;
  height: number;
}

export interface DesktopBrowserWindowOptions {
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  show: boolean;
  autoHideMenuBar: boolean;
  backgroundColor: string;
  icon?: string;
  titleBarStyle: 'hidden' | 'hiddenInset';
  titleBarOverlay?: TitleBarOverlayOptions;
  trafficLightPosition?: { x: number; y: number };
  webPreferences: {
    preload: string;
    sandbox: true;
    contextIsolation: true;
    nodeIntegration: false;
  };
}

export function rendererDocument(fileUrl: string, packaged: boolean, developmentUrl?: string) {
  const expected = new URL(!packaged && developmentUrl ? developmentUrl : fileUrl);
  return {
    url: expected.href,
    matches(url: string): boolean {
      if (url === expected.href) return true;
      const parsed = URL.parse(url);
      return (
        parsed !== null &&
        parsed.protocol === expected.protocol &&
        parsed.host === expected.host &&
        parsed.pathname === expected.pathname
      );
    },
  };
}

export interface RetainableDesktopWindow {
  once(event: 'closed', listener: () => void): unknown;
}

export class DesktopWindowRegistry<
  Window extends RetainableDesktopWindow = RetainableDesktopWindow,
> {
  readonly #windows = new Set<Window>();

  get size(): number {
    return this.#windows.size;
  }

  has(window: Window): boolean {
    return this.#windows.has(window);
  }

  [Symbol.iterator]() {
    return this.#windows.values();
  }

  retain(window: Window): Window {
    this.#windows.add(window);
    window.once('closed', () => this.#windows.delete(window));
    return window;
  }
}

// Keeps the native window surface in sync with the effective theme scheme so the
// initial paint and the title bar match the Renderer background.
export function resolveWindowBackgroundColor(scheme: 'light' | 'dark'): string {
  return scheme === 'light' ? '#ffffff' : '#09090b';
}

export function resolveTitleBarOverlay(scheme: 'light' | 'dark'): TitleBarOverlayOptions {
  return scheme === 'light'
    ? { color: '#ffffff', symbolColor: '#18181b', height: 48 }
    : { color: '#09090b', symbolColor: '#fafafa', height: 48 };
}

export function createBrowserWindowOptions(
  preloadPath: string,
  options: {
    platform?: NodeJS.Platform;
    scheme?: 'light' | 'dark';
    icon?: string | undefined;
  } = {},
): DesktopBrowserWindowOptions {
  const platform = options.platform ?? process.platform;
  const scheme = options.scheme ?? 'dark';
  const isWin = platform === 'win32';
  return {
    width: 1440,
    height: 900,
    minWidth: 360,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    // Match the Renderer Header so native controls live on the same surface.
    backgroundColor: resolveWindowBackgroundColor(scheme),
    ...(options.icon === undefined ? {} : { icon: options.icon }),
    titleBarStyle: isWin ? 'hidden' : 'hiddenInset',
    ...(isWin
      ? { titleBarOverlay: resolveTitleBarOverlay(scheme) }
      : {
          // Center the 12px traffic lights in the 56px Header instead of leaving them
          // visually detached at the top edge.
          trafficLightPosition: { x: 16, y: 20 },
        }),
    webPreferences: {
      preload: preloadPath,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  };
}
