# Tasks

## 1. Renderer 崩溃恢复

- [x] 1.1 先补失败测试：挂载一个会抛错的子组件时，顶层错误边界 MUST 显示恢复界面并记录错误；运行测试确认红
- [x] 1.2 在 `renderer-main.tsx` 外层加入 `RendererErrorBoundary` 与“重新加载”恢复界面；运行 1.1 用例转绿，并确认正常挂载路径不受影响

## 2. 批量关闭逐项结算

- [x] 2.1 先补失败测试：批量关闭中一个 `sessions.close` 拒绝或返回 `false` 时，成功项 MUST 移除、失败项 MUST 保留并展示错误；运行测试确认红
- [x] 2.2 在 `app.tsx` 将 `closeAllSessions` 与 `closeRangeSessions` 改为 `Promise.allSettled` 逐项结算，并按成功 ID 更新 Session、共享集合与输出历史；运行 2.1 用例转绿

## 3. 终端清屏语义

- [x] 3.1 删除 `terminal-view.tsx` 中基于 `containsTerminalClearSequence` 的预清屏与 `scrollToTop()`，并移除不再使用的 `terminal-output-state.ts` 匹配函数；运行现有 Renderer 测试与类型检查通过
- [x] 3.2 在真实 Electron 或终端组件测试中验证：`ESC[2J` 保留 scrollback、`ESC[3J` 可清除历史、同一块内文本与清屏顺序不倒置；记录实际结果

## 4. 有界应用退出

- [x] 4.1 先补失败测试：清理 Promise 永不 settle 时，退出流程 MUST 在固定上限内结束并记录未完成项；运行测试确认红
- [x] 4.2 在 `electron-main.ts` 的 `before-quit` 中加入 `Promise.race` 超时与超时后的 `app.exit(0)`；运行 4.1 用例转绿，并确认正常退出路径仍走既有清理

## 5. 真实 Electron 回归

- [x] 5.1 新增或扩展真实 Electron 冒烟脚本：启动应用、确认窗口与 preload API 可用、订阅 `mcp:approval`、触发正常退出并断言进程在时限内结束；本地运行并记录结果
- [x] 5.2 将冒烟脚本接入 CI 的适用步骤（平台条件运行），并更新 `docs/development/testing.md` 的验证矩阵；运行 `pnpm format:check` 与 `pnpm docs:check`

## 6. 整体验证

- [x] 6.1 运行 `pnpm verify`、`pnpm test:e2e`、真实 Electron 冒烟、`npx -y @fission-ai/openspec validate harden-desktop-failure-recovery --strict` 与 `git diff --check`，记录实际结果；未运行或受阻的检查如实记录
