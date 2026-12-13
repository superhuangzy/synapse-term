import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { updatePreferences } from './update-preferences.js';

describe('Update preferences', () => {
  it('defaults automatic checks to true when the file is missing', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-term-updates-'));
    const preferences = updatePreferences(directory);

    expect(await preferences.load()).toBe(true);
    expect(await readdir(directory)).toEqual([]);
  });

  it('backs up a corrupt preferences file and keeps the backup after the next save', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-term-updates-'));
    const path = join(directory, 'updates.json');
    await writeFile(path, '{"automaticChecks":', 'utf8');
    const preferences = updatePreferences(directory);

    expect(await preferences.load()).toBe(true);

    const backups = (await readdir(directory)).filter((name) =>
      name.startsWith('updates.json.corrupt-'),
    );
    expect(backups).toHaveLength(1);
    expect(backups[0]).toMatch(
      /^updates\.json\.corrupt-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/,
    );
    expect(await readFile(join(directory, backups[0]!), 'utf8')).toBe('{"automaticChecks":');

    await preferences.save(false);
    expect(
      (await readdir(directory)).filter((name) => name.startsWith('updates.json.corrupt-')),
    ).toHaveLength(1);
    expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({ automaticChecks: false });
  });

  it('treats a preferences file without a boolean field as corrupt', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-term-updates-'));
    const path = join(directory, 'updates.json');
    await writeFile(path, JSON.stringify({ automaticChecks: 'yes' }), 'utf8');
    const preferences = updatePreferences(directory);

    expect(await preferences.load()).toBe(true);
    expect(
      (await readdir(directory)).filter((name) => name.startsWith('updates.json.corrupt-')),
    ).toHaveLength(1);
  });
});
