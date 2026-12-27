import { describe, expect, it } from 'vitest';

import {
  createBrowserWindowOptions,
  resolveTitleBarOverlay,
  rendererDocument,
} from './electron-window.js';

describe('electron window options', () => {
  it('uses the same application document for startup, navigation and events', () => {
    const development = 'http://127.0.0.1:4173/';
    const file = 'file:///app/renderer/index.html';
    const packaged = rendererDocument(file, true, development);
    expect(packaged.url).toBe(file);
    expect(packaged.matches(file + '#settings')).toBe(true);
    expect(packaged.matches(development)).toBe(false);
    expect(packaged.matches('about:blank')).toBe(false);
    expect(packaged.matches('')).toBe(false);
    const dev = rendererDocument(file, false, development);
    expect(dev.url).toBe(development);
    expect(dev.matches(development + 'other.html')).toBe(false);
    expect(dev.matches(development)).toBe(true);
  });
  it('uses hidden titleBarOverlay on Windows synced to scheme', () => {
    const dark = createBrowserWindowOptions('/preload.cjs', { platform: 'win32', scheme: 'dark' });
    expect(dark.titleBarStyle).toBe('hidden');
    expect(dark.titleBarOverlay).toEqual(resolveTitleBarOverlay('dark'));
    expect(dark.trafficLightPosition).toBeUndefined();

    const light = createBrowserWindowOptions('/preload.cjs', {
      platform: 'win32',
      scheme: 'light',
    });
    expect(light.backgroundColor).toBe('#ffffff');
    expect(light.titleBarOverlay).toEqual(resolveTitleBarOverlay('light'));
  });

  it('keeps hiddenInset and traffic lights on macOS', () => {
    const mac = createBrowserWindowOptions('/preload.cjs', { platform: 'darwin', scheme: 'dark' });
    expect(mac.titleBarStyle).toBe('hiddenInset');
    expect(mac.trafficLightPosition).toEqual({ x: 16, y: 20 });
    expect(mac.titleBarOverlay).toBeUndefined();
  });
});
