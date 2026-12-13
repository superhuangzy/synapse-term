/* global window */
import { mkdtemp, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { _electron as electron } from '@playwright/test';

const devMode = process.argv.includes('--dev');
const appPath = devMode ? undefined : process.argv[2];
if (!devMode && appPath === undefined) {
  throw new Error('usage: node scripts/smoke-packaged-desktop.mjs <path-to-packaged-app> | --dev');
}

// --dev 使用已构建的 apps/desktop 目录启动真实 Electron，跳过打包态更新检查。
const launchTarget = devMode
  ? {
      args: ['.'],
      cwd: fileURLToPath(new URL('../apps/desktop', import.meta.url)),
    }
  : { executablePath: resolve(appPath) };
const userDataDirectory = await mkdtemp(
  join(tmpdir(), `synapse-term-smoke-${devMode ? 'dev' : basename(appPath)}-`),
);
const application = await electron.launch({
  ...launchTarget,
  args: [...(launchTarget.args ?? []), '--no-sandbox', `--user-data-dir=${userDataDirectory}`],
  env: {
    ...process.env,
    SYNAPSE_TERM_USER_DATA_DIR: userDataDirectory,
  },
  timeout: 30_000,
});
// Application close 之后 Playwright 不再提供 process 句柄，必须在退出前保存。
const electronProcess = application.process();

async function closeWithinTimeout(timeoutMs) {
  let timer;
  try {
    await Promise.race([
      application.close(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`应用未在 ${timeoutMs} 毫秒内退出`)), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
  if (electronProcess.exitCode === null) {
    throw new Error('应用退出后进程仍未结束');
  }
}

try {
  const page = await application.firstWindow({ timeout: 30_000 });
  await page.waitForSelector('.prototype-shell', { timeout: 20_000 });

  const approvalSubscription = await page.evaluate(() => {
    if (typeof window.synapseTerm?.mcp?.onApproval !== 'function') {
      throw new Error('mcp:approval subscription is unavailable');
    }
    const unsubscribe = window.synapseTerm.mcp.onApproval(() => undefined);
    if (typeof unsubscribe !== 'function') {
      throw new Error('mcp:approval subscription did not return an unsubscribe function');
    }
    unsubscribe();
    return true;
  });

  let version = 'dev';
  if (!devMode) {
    const updates = await page.evaluate(async () => {
      if (window.synapseTerm?.updates === undefined) {
        throw new Error('update preload API is unavailable');
      }
      return window.synapseTerm.updates.setAutomaticChecks(false);
    });
    if (updates.phase === 'unsupported' || updates.automaticChecks !== false) {
      throw new Error('packaged updater is unavailable or its preference was not saved');
    }
    version = updates.currentVersion;
  }

  const environment = await page.evaluate(async () => {
    if (window.synapseTerm === undefined) throw new Error('preload API is unavailable');
    return window.synapseTerm.sessions.environment();
  });
  const shell = environment.shells.find(
    (candidate) => candidate.available && candidate.executable !== undefined,
  );
  if (shell?.executable === undefined) throw new Error('no local shell is available');
  const home = homedir();

  const session = await page.evaluate(
    async ({ args, cwd, executable, title }) => {
      if (window.synapseTerm === undefined) throw new Error('preload API is unavailable');
      return window.synapseTerm.sessions.create({
        title,
        terminalType: 'Smoke',
        executable,
        args,
        cwd,
        env: {},
      });
    },
    {
      args: shell.args,
      cwd: home,
      executable: shell.executable,
      title: `smoke ${Date.now()}`,
    },
  );
  if (session.pty !== 'running') {
    throw new Error(`session is not running: ${session.pty}`);
  }

  const status = await page.evaluate(async () => {
    if (window.synapseTerm === undefined) throw new Error('preload API is unavailable');
    return window.synapseTerm.app.status();
  });

  const exitStartedAt = Date.now();
  await closeWithinTimeout(15_000);
  const exitDurationMs = Date.now() - exitStartedAt;

  console.log(
    JSON.stringify({
      ok: true,
      mode: devMode ? 'dev' : 'packaged',
      approvalSubscription,
      exitCode: electronProcess.exitCode,
      exitDurationMs,
      sessionId: session.id,
      sessions: status.sessions,
      version,
    }),
  );
} catch (error) {
  electronProcess.kill();
  throw error;
} finally {
  await rm(userDataDirectory, { recursive: true, force: true }).catch(() => undefined);
}
