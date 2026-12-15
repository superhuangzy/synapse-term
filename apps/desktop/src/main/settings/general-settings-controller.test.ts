import { describe, expect, it, vi } from 'vitest';

import { mkdtemp, writeFile } from 'node:fs/promises';
import type * as FsPromises from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { GeneralSettings } from './general-settings.js';
import { DEFAULT_GENERAL_SETTINGS } from './general-settings.js';
import { GeneralSettingsController } from './general-settings-controller.js';

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof FsPromises>();
  return { ...actual, writeFile: vi.fn(actual.writeFile) };
});

describe('GeneralSettingsController', () => {
  it('主题落盘失败后，读取与下一次字号修改都沿用上次成功的主题', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-term-general-controller-'));
    const applied: GeneralSettings[] = [];
    const controller = new GeneralSettingsController({
      settingsStoreDirectory: directory,
      apply: async (settings) => {
        applied.push(settings);
      },
    });
    const saved = await controller.updateSettings({ themeMode: 'dark' });
    vi.mocked(writeFile).mockRejectedValueOnce(new Error('disk full'));
    await expect(controller.updateSettings({ themeMode: 'light' })).rejects.toThrow('disk full');
    await expect(controller.getSettings()).resolves.toEqual(saved);
    expect(applied).toEqual([saved]);

    const terminalAppearance = { ...saved.terminalAppearance, fontSize: 18 };
    const next = await controller.updateSettings({ terminalAppearance });
    expect(next).toEqual({ ...saved, terminalAppearance });
    expect(applied).toEqual([saved, next]);
    await expect(controller.reload()).resolves.toEqual(next);
  });

  it('同时更新两个字段时按提交顺序合并，并各自应用和返回当次快照', async () => {
    const applied: GeneralSettings[] = [];
    const controller = new GeneralSettingsController({
      settingsStoreDirectory: await mkdtemp(join(tmpdir(), 'synapse-term-general-controller-')),
      apply: async (settings) => {
        applied.push(settings);
      },
    });
    const [first, second] = await Promise.all([
      controller.updateSettings({ themeMode: 'light' }),
      controller.updateSettings({ hideCompletionProbeEcho: false }),
    ]);
    expect(first).toMatchObject({ themeMode: 'light', hideCompletionProbeEcho: true });
    expect(second).toMatchObject({ themeMode: 'light', hideCompletionProbeEcho: false });
    expect(applied).toEqual([first, second]);
    await expect(controller.reload()).resolves.toEqual(second);
  });

  it('预设保存失败不会阻止已排队的字号修改或在重开时带入失败的选择', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-term-general-controller-'));
    const options = { settingsStoreDirectory: directory, apply: vi.fn(async () => undefined) };
    const controller = new GeneralSettingsController(options);
    const saved = await controller.updateSettings({ shortcutPreset: 'iterm2' });
    vi.mocked(writeFile).mockRejectedValueOnce(new Error('disk full'));
    const failed = controller.updateSettings({ shortcutPreset: 'default' });
    const queued = controller.updateSettings({
      terminalAppearance: { ...saved.terminalAppearance, fontSize: 19 },
    });
    await expect(failed).rejects.toThrow('disk full');
    await expect(queued).resolves.toMatchObject({
      shortcutPreset: 'iterm2',
      terminalAppearance: { fontSize: 19 },
    });
    await expect(new GeneralSettingsController(options).reload()).resolves.toEqual(await queued);
  });

  it('applies the default and persisted preference through Main', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-term-general-controller-'));
    const applied: GeneralSettings[] = [];
    const controller = new GeneralSettingsController({
      settingsStoreDirectory: directory,
      apply: async (settings) => {
        applied.push(settings);
      },
    });

    await expect(controller.reload()).resolves.toEqual(DEFAULT_GENERAL_SETTINGS);
    await expect(controller.updateSettings({ hideCompletionProbeEcho: false })).resolves.toEqual({
      ...DEFAULT_GENERAL_SETTINGS,
      hideCompletionProbeEcho: false,
    });
    const reloaded = new GeneralSettingsController({
      settingsStoreDirectory: directory,
      apply: async (settings) => {
        applied.push(settings);
      },
    });
    await expect(reloaded.reload()).resolves.toEqual({
      ...DEFAULT_GENERAL_SETTINGS,
      hideCompletionProbeEcho: false,
    });
    expect(applied.map((settings) => settings.hideCompletionProbeEcho)).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('applies theme mode and custom palette updates through Main', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-term-general-controller-'));
    const applied: GeneralSettings[] = [];
    const controller = new GeneralSettingsController({
      settingsStoreDirectory: directory,
      apply: async (settings) => {
        applied.push(settings);
      },
    });

    await controller.updateSettings({
      themeMode: 'light',
      customTheme: {
        enabled: true,
        background: '#111111',
        foreground: '#eeeeee',
        accent: '#3366ff',
      },
    });

    expect(applied.at(-1)).toEqual({
      ...DEFAULT_GENERAL_SETTINGS,
      themeMode: 'light',
      customTheme: {
        enabled: true,
        background: '#111111',
        foreground: '#eeeeee',
        accent: '#3366ff',
      },
    });
  });
});
