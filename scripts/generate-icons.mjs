import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

if (process.platform !== 'darwin') {
  throw new Error('icon generation currently requires macOS (sips + iconutil)');
}

const workspace = resolve(import.meta.dirname, '..');
const svg = join(workspace, 'apps/desktop/src/renderer/assets/synapse-term-logo.svg');
const png1024 = join(workspace, 'build/icon.png');
const iconset = join(workspace, 'build/icon.iconset');
const icns = join(workspace, 'build/icon.icns');

mkdirSync(join(workspace, 'build'), { recursive: true });
rmSync(iconset, { recursive: true, force: true });

// 仅平台图标需要浅色底板，工作区继续使用透明标志。
const mark = readFileSync(svg, 'utf8');
const artwork = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 512 512">
  <rect x="32" y="32" width="448" height="448" rx="100" fill="#f7f6f2"/>
  <g transform="translate(256 256) scale(0.76) translate(-256 -256)">${mark}</g>
</svg>`;
const temp = mkdtempSync(join(tmpdir(), 'synapse-term-icon-'));
try {
  const platformSvg = join(temp, 'icon.svg');
  writeFileSync(platformSvg, artwork);
  execFileSync('sips', ['-s', 'format', 'png', platformSvg, '--out', png1024], {
    stdio: 'inherit',
  });
} finally {
  rmSync(temp, { recursive: true, force: true });
}

mkdirSync(iconset, { recursive: true });
for (const size of [16, 32, 128, 256, 512]) {
  const base = join(iconset, `icon_${size}x${size}.png`);
  const retina = join(iconset, `icon_${size}x${size}@2x.png`);
  execFileSync('sips', ['-z', String(size), String(size), png1024, '--out', base], {
    stdio: 'ignore',
  });
  execFileSync('sips', ['-z', String(size * 2), String(size * 2), png1024, '--out', retina], {
    stdio: 'ignore',
  });
}
execFileSync(
  'sips',
  ['-z', '1024', '1024', png1024, '--out', join(iconset, 'icon_512x512@2x.png')],
  {
    stdio: 'ignore',
  },
);
execFileSync('iconutil', ['-c', 'icns', iconset, '-o', icns], { stdio: 'inherit' });
rmSync(iconset, { recursive: true, force: true });

console.log(`generated ${png1024} and ${icns}`);
