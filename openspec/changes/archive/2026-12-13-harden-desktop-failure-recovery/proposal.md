## Why

预研（2026-12-13）确认桌面端缺少失败恢复路径：Renderer 没有 ErrorBoundary，任一组件异常导致整窗白屏且 Main 不会重载；批量关闭使用 `Promise.all`，单个会话关闭失败会让已成功关闭的会话留在列表形成死标签；终端输出只要包含 `ESC[2J` 或 `ESC[3J` 就先 `terminal.clear()` 并强制回到顶部，抹掉 10k 行 scrollback 且与写入顺序倒置；应用退出等待清理 Promise 没有超时，任一环节挂起会让应用永远退不出、Windows 安装卡死。E2E 只运行 Vite 浏览器层，主进程安全边界与真实 Electron 启动没有回归覆盖。

## What Changes

- Renderer 顶层增加 ErrorBoundary：组件异常时展示可识别的恢复界面与“重新加载”操作，不得整窗白屏；错误必须记录，恢复后重新挂载工作区。
- 批量关闭（全部、左侧、右侧）改为逐个会话结算：成功关闭的会话立即从列表移除，失败的会话保留并展示错误；不得因单项失败留下已关闭会话的死标签，也不得把失败项当成成功。
- 终端清屏序列按语义处理：`ESC[2J` 只清屏并保留 scrollback；`ESC[3J` 才允许清除滚动历史；清屏不得通过预先 `terminal.clear()` 打乱写入顺序或强制把用户滚动位置拉回顶部。
- 应用退出清理增加有界等待：超时后仍必须退出，并在退出前记录未完成的清理项；不得无限挂起。
- 将真实 Electron 启动/退出与 preload 边界纳入 E2E 或冒烟脚本；至少覆盖窗口创建、审批事件通道与正常退出。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `desktop-terminal`: 增加 Renderer 崩溃恢复、批量关闭部分失败恢复与清屏序列语义。
- `desktop-runtime-assurance`: 增加有界应用退出要求。

## Impact

- `apps/desktop/src/renderer`：新增 ErrorBoundary 与恢复界面；`app.tsx` 批量关闭改用逐项结算；`terminal/terminal-output-state.ts` 与 `terminal-view.tsx` 区分 2J/3J。
- `apps/desktop/src/main`：`electron-main.ts` 的 `before-quit` 清理增加超时兜底。
- E2E/冒烟：Playwright 或现有 `smoke-packaged-desktop` 脚本接入真实 Electron 生命周期检查；CI 配置按现有工作流调整。
- 文档：`docs/guides/troubleshooting.md` 补充白屏恢复与退出超时说明；`docs/development/testing.md` 更新验证矩阵。
- 验证范围：`pnpm verify`、`pnpm test:e2e`、真实 Electron 冒烟、`openspec validate harden-desktop-failure-recovery --strict`、`git diff --check`。
