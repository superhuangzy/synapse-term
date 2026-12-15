import { describe, expect, it, vi } from 'vitest';

import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import type * as FsPromises from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DEFAULT_TERMINAL_APPEARANCE } from '../../shared/contracts.js';
import {
  createGeneralSettingsStore,
  DEFAULT_CUSTOM_THEME,
  DEFAULT_GENERAL_SETTINGS,
  DEFAULT_TERMINAL_TEXT,
  sanitizeGeneralSettings,
} from './general-settings.js';

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof FsPromises>();
  return { ...actual, writeFile: vi.fn(actual.writeFile) };
});

describe('General settings', () => {
  it('旧版或无效的分屏预设回退默认键位，合法选择在重新加载后保留', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-term-general-'));
    const store = createGeneralSettingsStore(directory);
    await expect(store.load()).resolves.toMatchObject({ shortcutPreset: 'default' });
    for (const value of [{ themeMode: 'dark' }, { themeMode: 'dark', shortcutPreset: 'unknown' }]) {
      await writeFile(store.path, JSON.stringify(value));
      await expect(store.load()).resolves.toMatchObject({
        themeMode: 'dark',
        shortcutPreset: 'default',
      });
    }
    await store.save({ ...DEFAULT_GENERAL_SETTINGS, shortcutPreset: 'iterm2' });
    await expect(createGeneralSettingsStore(directory).load()).resolves.toMatchObject({
      shortcutPreset: 'iterm2',
    });
  });

  it('defaults to system theme with disabled custom palette and accepts valid theme fields', () => {
    expect(sanitizeGeneralSettings(undefined)).toEqual(DEFAULT_GENERAL_SETTINGS);
    expect(sanitizeGeneralSettings({ hideCompletionProbeEcho: false })).toEqual({
      ...DEFAULT_GENERAL_SETTINGS,
      hideCompletionProbeEcho: false,
    });
    expect(sanitizeGeneralSettings({ hideCompletionProbeEcho: 'false' })).toEqual(
      DEFAULT_GENERAL_SETTINGS,
    );
  });

  it('accepts a valid theme mode and custom palette', () => {
    expect(
      sanitizeGeneralSettings({
        hideCompletionProbeEcho: false,
        themeMode: 'light',
        customTheme: {
          enabled: true,
          background: '#111111',
          foreground: '#eeeeee',
          accent: '#3366ff',
        },
      }),
    ).toEqual({
      hideCompletionProbeEcho: false,
      themeMode: 'light',
      shortcutPreset: 'default',
      customTheme: {
        enabled: true,
        background: '#111111',
        foreground: '#eeeeee',
        accent: '#3366ff',
      },
      terminalAppearance: DEFAULT_TERMINAL_APPEARANCE,
    });
  });

  it('rejects invalid theme mode and malformed palette colors', () => {
    const sanitized = sanitizeGeneralSettings({
      themeMode: 'sepia',
      customTheme: {
        enabled: 'yes',
        background: 'white',
        foreground: '#GGGGGG',
        accent: 123,
      },
    });
    expect(sanitized.themeMode).toBe(DEFAULT_GENERAL_SETTINGS.themeMode);
    expect(sanitized.customTheme).toEqual(DEFAULT_CUSTOM_THEME);
  });

  it('defaults terminal appearance when the field is missing or not an object', () => {
    expect(sanitizeGeneralSettings({}).terminalAppearance).toEqual(DEFAULT_TERMINAL_APPEARANCE);
    expect(sanitizeGeneralSettings(undefined).terminalAppearance).toEqual(
      DEFAULT_TERMINAL_APPEARANCE,
    );
    expect(sanitizeGeneralSettings({ terminalAppearance: 'large' }).terminalAppearance).toEqual(
      DEFAULT_TERMINAL_APPEARANCE,
    );
  });

  it('falls back each invalid terminal appearance field independently', () => {
    const sanitized = sanitizeGeneralSettings({
      terminalAppearance: {
        fontSize: 99,
        fontFamily: 'comic-sans',
        cursorStyle: 'bogus',
        scrollback: 20_000,
      },
    });

    expect(sanitized.terminalAppearance).toEqual({
      ...DEFAULT_TERMINAL_APPEARANCE,
      scrollback: 20_000,
    });
  });

  it('accepts terminal appearance bounds and rejects out-of-range values', () => {
    expect(
      sanitizeGeneralSettings({
        terminalAppearance: {
          fontSize: 10,
          fontFamily: 'system-mono',
          cursorStyle: 'underline',
          scrollback: 1_000,
        },
      }).terminalAppearance,
    ).toEqual({
      fontSize: 10,
      fontFamily: 'system-mono',
      cursorStyle: 'underline',
      scrollback: 1_000,
    });
    expect(
      sanitizeGeneralSettings({
        terminalAppearance: {
          fontSize: 26,
          fontFamily: 'jetbrains-mono',
          cursorStyle: 'bar',
          scrollback: 50_000,
        },
      }).terminalAppearance,
    ).toEqual({
      fontSize: 26,
      fontFamily: 'jetbrains-mono',
      cursorStyle: 'bar',
      scrollback: 50_000,
    });

    const invalid = sanitizeGeneralSettings({
      terminalAppearance: {
        fontSize: 9,
        fontFamily: 'system-mono',
        cursorStyle: 'bar',
        scrollback: 50_001,
      },
    }).terminalAppearance;
    expect(invalid.fontSize).toBe(DEFAULT_TERMINAL_APPEARANCE.fontSize);
    expect(invalid.scrollback).toBe(DEFAULT_TERMINAL_APPEARANCE.scrollback);
    expect(invalid.fontFamily).toBe('system-mono');
    expect(invalid.cursorStyle).toBe('bar');
  });

  it('persists only the validated general setting including theme fields', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-term-general-'));
    const store = createGeneralSettingsStore(directory);
    const saved = {
      hideCompletionProbeEcho: false,
      themeMode: 'dark' as const,
      shortcutPreset: 'iterm2' as const,
      customTheme: {
        enabled: true,
        background: '#000001',
        foreground: '#fefefe',
        accent: '#00ff00',
      },
      terminalAppearance: {
        fontSize: 18,
        fontFamily: 'system-mono' as const,
        cursorStyle: 'bar' as const,
        scrollback: 20_000,
      },
    };
    await store.save(saved);

    expect(await store.load()).toEqual(saved);
    expect(JSON.parse(await readFile(store.path, 'utf8'))).toEqual(saved);
  });

  it('keeps a validated terminal text palette and drops an absent one', () => {
    const withText = sanitizeGeneralSettings({
      customTheme: {
        enabled: true,
        background: '#111111',
        foreground: '#eeeeee',
        accent: '#3366ff',
        terminalText: {
          black: '#000000',
          red: '#ff0000',
          green: '#00ff00',
          yellow: '#ffff00',
          blue: '#0000ff',
          magenta: '#ff00ff',
          cyan: '#00ffff',
          white: '#ffffff',
          brightBlack: '#333333',
          brightRed: '#ff3333',
          brightGreen: '#33ff33',
          brightYellow: '#ffff33',
          brightBlue: '#3333ff',
          brightMagenta: '#ff33ff',
          brightCyan: '#33ffff',
          brightWhite: '#f4f4f5',
        },
      },
    });
    expect(withText.customTheme.terminalText?.red).toBe('#ff0000');
    expect(withText.customTheme.terminalText?.cyan).toBe('#00ffff');

    const withoutText = sanitizeGeneralSettings({
      customTheme: {
        enabled: true,
        background: '#111111',
        foreground: '#eeeeee',
        accent: '#3366ff',
      },
    });
    expect(withoutText.customTheme.terminalText).toBeUndefined();
  });

  it('fills invalid terminal text colors with defaults and rejects non-object values', () => {
    const partial = sanitizeGeneralSettings({
      customTheme: {
        enabled: true,
        background: '#111111',
        foreground: '#eeeeee',
        accent: '#3366ff',
        terminalText: { red: 'nope', blue: '#0000ff' },
      },
    });
    expect(partial.customTheme.terminalText?.red).toBe(DEFAULT_TERMINAL_TEXT.red);
    expect(partial.customTheme.terminalText?.blue).toBe('#0000ff');
    expect(partial.customTheme.terminalText?.green).toBe(DEFAULT_TERMINAL_TEXT.green);

    const invalid = sanitizeGeneralSettings({
      customTheme: {
        enabled: true,
        background: '#111111',
        foreground: '#eeeeee',
        accent: '#3366ff',
        terminalText: 'not-an-object',
      },
    });
    expect(invalid.customTheme.terminalText).toBeUndefined();
  });

  it('serializes concurrent saves so a queued save waits for the active write', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-term-general-'));
    const store = createGeneralSettingsStore(directory);
    const writeFileMock = vi.mocked(writeFile);
    writeFileMock.mockClear();
    const originalWriteFile = writeFileMock.getMockImplementation();

    type WriteFileCall = (path: string, data: string, encoding: 'utf8') => Promise<void>;
    let releaseFirstWrite!: () => void;
    const firstWriteGate = new Promise<void>((resolve) => {
      releaseFirstWrite = resolve;
    });
    let markFirstWriteStarted!: () => void;
    const firstWriteStarted = new Promise<void>((resolve) => {
      markFirstWriteStarted = resolve;
    });
    const delayedWrite: WriteFileCall = async (path, data, encoding) => {
      markFirstWriteStarted();
      await firstWriteGate;
      if (originalWriteFile === undefined) throw new Error('writeFile 缺少原始实现');
      await (originalWriteFile as unknown as WriteFileCall)(path, data, encoding);
    };
    writeFileMock.mockImplementationOnce(delayedWrite as unknown as typeof writeFile);

    const dark = { ...DEFAULT_GENERAL_SETTINGS, themeMode: 'dark' as const };
    const light = { ...DEFAULT_GENERAL_SETTINGS, themeMode: 'light' as const };
    const firstSave = store.save(dark);
    await firstWriteStarted;
    const secondSave = store.save(light);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(writeFileMock).toHaveBeenCalledTimes(1);

    releaseFirstWrite();
    await Promise.all([firstSave, secondSave]);
    expect(writeFileMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(await readFile(store.path, 'utf8'))).toMatchObject({ themeMode: 'light' });
  });

  it('backs up an unparseable settings file before falling back to defaults', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-term-general-'));
    const path = join(directory, 'general.json');
    await writeFile(path, '{"themeMode":', 'utf8');
    const store = createGeneralSettingsStore(directory);

    expect(await store.load()).toEqual(DEFAULT_GENERAL_SETTINGS);

    const backups = (await readdir(directory)).filter((name) =>
      name.startsWith('general.json.corrupt-'),
    );
    expect(backups).toHaveLength(1);
    expect(backups[0]).toMatch(
      /^general\.json\.corrupt-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/,
    );
    await expect(readFile(path, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await readFile(join(directory, backups[0]!), 'utf8')).toBe('{"themeMode":');

    await store.save({ ...DEFAULT_GENERAL_SETTINGS, themeMode: 'dark' });
    expect(
      (await readdir(directory)).filter((name) => name.startsWith('general.json.corrupt-')),
    ).toHaveLength(1);
    expect(JSON.parse(await readFile(path, 'utf8'))).toMatchObject({ themeMode: 'dark' });
  });

  it('does not create a corrupt backup when the settings file never existed', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-term-general-'));
    const store = createGeneralSettingsStore(directory);

    expect(await store.load()).toEqual(DEFAULT_GENERAL_SETTINGS);
    expect(await readdir(directory)).toEqual([]);
  });

  it('backs up a settings file whose JSON value is not a settings object', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-term-general-'));
    await writeFile(join(directory, 'general.json'), JSON.stringify('legacy-value'), 'utf8');
    const store = createGeneralSettingsStore(directory);

    expect(await store.load()).toEqual(DEFAULT_GENERAL_SETTINGS);
    expect(
      (await readdir(directory)).filter((name) => name.startsWith('general.json.corrupt-')),
    ).toHaveLength(1);
  });
});
