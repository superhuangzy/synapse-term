import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import type * as FsPromises from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import {
  createMcpSettingsStore,
  DEFAULT_MCP_PORT,
  generateMcpToken,
  sanitizeMcpSettings,
} from './mcp-settings.js';

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof FsPromises>();
  return { ...actual, writeFile: vi.fn(actual.writeFile) };
});

const DEFAULT_SETTINGS = {
  enabled: false,
  approvalMode: 'read_only',
  port: DEFAULT_MCP_PORT,
} as const;

describe('MCP settings', () => {
  it('defaults to disabled and read-only', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-mcp-'));
    const settings = await createMcpSettingsStore(directory).load();
    expect(settings).toEqual({ enabled: false, approvalMode: 'read_only', port: 4_739 });
  });

  it('falls back to the fixed default port when the persisted port is missing or invalid', () => {
    expect(sanitizeMcpSettings({ enabled: true, approvalMode: 'managed' })).toEqual({
      enabled: true,
      approvalMode: 'managed',
      port: 4_739,
    });
    expect(sanitizeMcpSettings({ enabled: true, approvalMode: 'managed', port: 0 })).toEqual({
      enabled: true,
      approvalMode: 'managed',
      port: 4_739,
    });
  });

  it('falls back to safe defaults for corrupt JSON or unknown values', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-mcp-'));
    const path = join(directory, 'settings.json');
    const store = createMcpSettingsStore(directory);
    await writeFile(path, '{enabled:true,', 'utf8');
    expect(await store.load()).toEqual({ enabled: false, approvalMode: 'read_only', port: 4_739 });

    await writeFile(
      path,
      JSON.stringify({ enabled: true, approvalMode: 'root', token: '', port: 99_999 }),
      'utf8',
    );
    expect(await store.load()).toEqual({ enabled: false, approvalMode: 'read_only', port: 4_739 });
  });

  it('sanitizes persisted fields and saves atomically enough for restart', async () => {
    expect(
      sanitizeMcpSettings({
        enabled: true,
        approvalMode: 'full',
        token: 'token',
        port: 3_000,
        attackerField: true,
      }),
    ).toEqual({ enabled: true, approvalMode: 'full', token: 'token', port: 3_000 });

    const directory = await mkdtemp(join(tmpdir(), 'synapse-mcp-'));
    const store = createMcpSettingsStore(directory);
    const settings = {
      enabled: true,
      approvalMode: 'managed',
      port: 4_739,
      token: generateMcpToken(),
    } as const;
    await store.save(settings);
    expect(JSON.parse(await readFile(join(directory, 'settings.json'), 'utf8'))).toEqual(settings);
  });

  it('serializes concurrent saves so a queued save waits for the active write', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-mcp-'));
    const store = createMcpSettingsStore(directory);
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

    const disallowed = { ...DEFAULT_SETTINGS, approvalMode: 'read_only' as const };
    const allowed = { ...DEFAULT_SETTINGS, enabled: true, approvalMode: 'managed' as const };
    const firstSave = store.save(disallowed);
    await firstWriteStarted;
    const secondSave = store.save(allowed);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(writeFileMock).toHaveBeenCalledTimes(1);

    releaseFirstWrite();
    await Promise.all([firstSave, secondSave]);
    expect(writeFileMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(await readFile(store.path, 'utf8'))).toMatchObject({
      enabled: true,
      approvalMode: 'managed',
    });
  });

  it('backs up an unparseable settings file before falling back to defaults', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-mcp-'));
    const path = join(directory, 'settings.json');
    await writeFile(path, '{enabled:true,', 'utf8');
    const store = createMcpSettingsStore(directory);

    expect(await store.load()).toEqual(DEFAULT_SETTINGS);

    const backups = (await readdir(directory)).filter((name) =>
      name.startsWith('settings.json.corrupt-'),
    );
    expect(backups).toHaveLength(1);
    expect(backups[0]).toMatch(
      /^settings\.json\.corrupt-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/,
    );
    expect(await readFile(join(directory, backups[0]!), 'utf8')).toBe('{enabled:true,');

    await store.save({ ...DEFAULT_SETTINGS, enabled: true, approvalMode: 'managed' });
    expect(
      (await readdir(directory)).filter((name) => name.startsWith('settings.json.corrupt-')),
    ).toHaveLength(1);
  });

  it('does not create a corrupt backup when the settings file never existed', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-mcp-'));
    const store = createMcpSettingsStore(directory);

    expect(await store.load()).toEqual(DEFAULT_SETTINGS);
    expect(await readdir(directory)).toEqual([]);
  });

  it('backs up a settings file whose approval mode fails validation', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-mcp-'));
    const path = join(directory, 'settings.json');
    await writeFile(path, JSON.stringify({ enabled: true, approvalMode: 'root' }), 'utf8');
    const store = createMcpSettingsStore(directory);

    expect(await store.load()).toEqual(DEFAULT_SETTINGS);
    expect(
      (await readdir(directory)).filter((name) => name.startsWith('settings.json.corrupt-')),
    ).toHaveLength(1);
  });
});
