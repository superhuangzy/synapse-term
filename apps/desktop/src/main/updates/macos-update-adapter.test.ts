import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { MacosUpdateAdapter } from './macos-update-adapter.js';
import { UpdateVerificationError } from './update-adapter.js';

describe('macOS signed update staging', () => {
  it('verifies Ed25519 before installation and rejects a changed download', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'synapse-update-test-'));
    const staging = join(directory, 'staging');
    await writeFile(staging, 'temporarily unavailable');
    const keys = generateKeyPairSync('ed25519');
    const bytes = Buffer.from('the signed DMG fixture');
    const publicKey = Buffer.from(
      keys.publicKey.export({ format: 'jwk' }).x!,
      'base64url',
    ).toString('base64');
    const signature = sign(null, bytes, keys.privateKey).toString('base64');
    const base = 'https://github.com/superhuangzy/synapse-term/releases/download/v0.6.0/';
    const filename = 'Synapse-Term-0.6.0-arm64.dmg';
    let downloaded = bytes;
    let installations = 0;
    let readOnlyVolume = false;
    const engine = new MacosUpdateAdapter({
      currentVersion: '0.5.1',
      cacheDirectory: staging,
      native: {
        check: async () => ({
          version: '0.6.0',
          url: base + filename,
          length: bytes.length,
          signature,
          publicKey,
        }),
        install: async () => {
          installations++;
        },
        prepare: async () => {
          if (readOnlyVolume) throw new Error('Read-only application volume');
        },
        dispose: async () => undefined,
      },
      fetcher: async (url) =>
        String(url).includes('api.github.com')
          ? Response.json([
              {
                tag_name: 'v0.6.0',
                draft: false,
                prerelease: false,
                assets: [filename, 'appcast.xml'].map((name) => ({
                  name,
                  size: bytes.length,
                  browser_download_url: base + name,
                })),
              },
            ])
          : new Response(new Uint8Array(downloaded)),
    });
    try {
      const signal = new AbortController().signal;
      expect(await engine.check(signal)).toMatchObject({ version: '0.6.0' });
      await expect(engine.download(signal, () => undefined)).rejects.toThrow();
      await rm(staging);
      await mkdir(join(staging, 'download-orphan'), { recursive: true });
      await writeFile(join(staging, 'download-orphan/update.dmg'), 'incomplete download');
      await writeFile(join(staging, 'unrelated.txt'), 'retained');
      await engine.download(signal, () => undefined);
      await expect(readFile(join(staging, 'download-orphan/update.dmg'))).rejects.toThrow();
      expect(await readFile(join(staging, 'unrelated.txt'), 'utf8')).toBe('retained');
      await engine.prepare();
      expect(installations).toBe(0);
      readOnlyVolume = true;
      await expect(engine.prepare()).rejects.toThrow('Read-only application volume');
      readOnlyVolume = false;
      downloaded = Buffer.from('bad signed DMG fixture');
      await expect(engine.download(signal, () => undefined)).rejects.toBeInstanceOf(
        UpdateVerificationError,
      );
      expect(installations).toBe(0);
    } finally {
      await engine.dispose();
      await rm(directory, { recursive: true, force: true });
    }
  });
});
