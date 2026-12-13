# Tasks

## 1. 单实例运行

- [x] 1.1 在 `apps/desktop/src/main/electron-main.ts` 的 ready 之前申请 `app.requestSingleInstanceLock()`，未获得锁时退出；注册 `second-instance` 以恢复并聚焦现有窗口或创建新窗口。验证：`pnpm build` 通过，并用真实 Electron 连续启动两次，确认第二个进程退出、第一个窗口获得焦点且 MCP 端口只被绑定一次（记录实际结果）

## 2. 设置持久化

- [x] 2.1 先补失败测试：对同一设置文件并发调用 `save()` 时写入 MUST 串行（可用 mock 延迟第一次写入），损坏 JSON 加载后 MUST 生成带时间戳的 `.corrupt-*` 备份；运行测试确认红
- [x] 2.2 在 `apps/desktop/src/main/settings` 实现共用的串行写入 helper，并接入 `general-settings.ts` 与 `update-preferences.ts`；运行 2.1 用例转绿，并确认既有设置测试不回归
- [x] 2.3 在 `packages/mcp-runtime/src/mcp/mcp-settings.ts` 实现同样的串行写入与损坏备份语义；补充测试并通过
- [x] 2.4 在 `docs/guides/troubleshooting.md` 补充设置损坏备份位置与恢复步骤；运行 `pnpm format:check` 与 `pnpm docs:check`

## 3. 审批队列交接

- [x] 3.1 先补失败测试：裁决请求 A 时若当前状态已变为请求 B，条件更新 MUST 保留 B；运行测试确认红
- [x] 3.2 在 `apps/desktop/src/renderer/app.tsx` 将 `decideApproval` 的清理改为按请求 ID 条件更新，并补充队列“每项至少展示一次”的测试；运行测试转绿

## 4. Session 输出消费者隔离

- [x] 4.1 在 `packages/terminal-service` 先补失败测试：一个输出监听器抛错时其他监听器仍收到事件、`pty_exit` 仍送达、进程无未处理拒绝；运行测试确认红
- [x] 4.2 在 `session-actor.ts` 为 `#emit` 增加逐监听器隔离与日志，并为三处 `void #enqueue(...)` 补拒绝处理；运行 4.1 用例转绿，确认既有输出顺序与退出测试不回归

## 5. 整体验证

- [x] 5.1 运行 `pnpm verify`、`pnpm test:e2e`、`npx -y @fission-ai/openspec validate harden-runtime-stability --strict` 与 `git diff --check`，记录实际结果；单实例行为附真实 Electron 冒烟证据，未运行或受阻的检查如实记录
