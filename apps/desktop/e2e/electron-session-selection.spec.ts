import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { _electron, expect, test, type ElectronApplication } from '@playwright/test';

const appRoot = fileURLToPath(new URL('../', import.meta.url));

test('真实 PTY 多选、左右范围和全部关闭只处理打开确认时的 ID', async () => {
  test.skip(!process.env.SYNAPSE_TERM_ELECTRON_E2E, 'real Electron verification is opt-in');
  const directory = await mkdtemp(join(tmpdir(), 'synapse-electron-selection-'));
  let desktop: ElectronApplication | undefined;
  try {
    desktop = await _electron.launch({
      args: ['.'],
      cwd: appRoot,
      env: { ...process.env, SYNAPSE_TERM_USER_DATA_DIR: directory },
    });
    const page = await desktop.firstWindow();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.waitForSelector('.prototype-shell');
    const create = (label: string) =>
      page.evaluate((input) => window.synapseTerm!.sessions.create(input), {
        title: '同名终端',
        terminalType: 'Node',
        executable: process.execPath,
        args: ['-e', 'console.log("READY_"+process.argv[1]);setInterval(()=>{},1000)', label],
        cwd: directory,
        env: {},
      });
    const ids = () =>
      page.evaluate(async () => (await window.synapseTerm!.sessions.list()).map(({ id }) => id));
    const first = await create('A');
    const kept = await create('B');
    const third = await create('C');
    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(3);
    await tabs.nth(1).click();
    const pane = page.locator('[data-pane-id][data-focused="true"]');
    await expect(pane.locator('.xterm-rows')).toContainText('READY_B');
    const all = page.getByRole('button', { name: '全部会话', exact: true });
    await all.click();
    await page.getByRole('button', { name: '打开会话总览', exact: true }).click();
    const overview = page.getByRole('complementary', { name: '会话总览' });
    await overview.getByRole('button', { name: '多选', exact: true }).click();
    for (const id of [third.id, first.id]) {
      await overview.getByRole('combobox').fill(id);
      await overview.getByRole('checkbox', { name: `勾选 同名终端 ${id}`, exact: true }).check();
    }
    await expect(overview.getByRole('status')).toContainText('已选 2（筛选隐藏 1）');
    await overview.getByRole('button', { name: '关闭已选' }).click();
    const confirm = page.getByRole('alertdialog', { name: '操作确认' });
    const targets = confirm.getByRole('list', { name: '待关闭会话' }).locator('code');
    await expect(targets).toHaveText([first.id, third.id]);
    const added = await create('D');
    await expect(tabs).toHaveCount(4);
    await expect(targets).toHaveText([first.id, third.id]);
    await confirm.getByRole('button', { name: '确认关闭', exact: true }).click();
    await expect(confirm).toHaveCount(0);
    expect(await ids()).toEqual([kept.id, added.id]);
    await expect(pane).toHaveAttribute('data-session-id', kept.id);
    await expect(pane.locator('.xterm-rows')).toContainText('READY_B');
    await overview.getByRole('button', { name: '关闭会话总览' }).click();

    const closeSide = async (index: number, action: string) => {
      await tabs.nth(index).click({ button: 'right' });
      await page.getByRole('menuitem', { name: action, exact: true }).click();
    };
    await closeSide(0, '关闭右侧所有');
    await expect(targets).toHaveText([added.id]);
    const newRight = await create('E');
    await expect(tabs).toHaveCount(3);
    await expect(targets).toHaveText([added.id]);
    await expect(confirm).toContainText('清单中的 1 个终端会话');
    const submitRange = confirm.getByRole('button', { name: '关闭所选', exact: true });
    await submitRange.click();
    await expect(confirm).toHaveCount(0);
    expect(await ids()).toEqual([kept.id, newRight.id]);
    await expect(pane).toHaveAttribute('data-session-id', kept.id);
    await expect(pane.locator('.xterm-rows')).toContainText('READY_B');
    await tabs.nth(1).click();
    await expect(pane).toHaveAttribute('data-session-id', newRight.id);
    await expect(pane.locator('.xterm-rows')).toContainText('READY_E');

    await closeSide(1, '关闭左侧所有');
    await expect(targets).toHaveText([kept.id]);
    await confirm.getByRole('button', { name: '取消', exact: true }).click();
    await expect(confirm).toHaveCount(0);
    expect(await ids()).toEqual([kept.id, newRight.id]);
    await closeSide(1, '关闭左侧所有');
    await expect(targets).toHaveText([kept.id]);
    await submitRange.click();
    await expect(confirm).toHaveCount(0);
    expect(await ids()).toEqual([newRight.id]);
    await expect(pane.locator('.xterm-rows')).toContainText('READY_E');
    const extra = await create('F');
    await expect(tabs).toHaveCount(2);
    await all.click();
    await page.getByRole('button', { name: '关闭全部终端', exact: true }).click();
    await expect(targets).toHaveText([newRight.id, extra.id]);
    const later = await create('G');
    await expect(tabs).toHaveCount(3);
    await expect(targets).toHaveText([newRight.id, extra.id]);
    await confirm.getByRole('button', { name: '全部关闭', exact: true }).click();
    await expect(confirm).toHaveCount(0);
    expect(await ids()).toEqual([later.id]);
    await expect(tabs).toHaveCount(1);
    await tabs.click();
    await expect(pane).toHaveAttribute('data-session-id', later.id);
    await expect(pane.locator('.xterm-rows')).toContainText('READY_G');
    expect(errors).toEqual([]);
  } finally {
    try {
      await desktop?.close();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
});
