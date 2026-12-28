# Tasks

## 1. 退出信息与辨认

- [ ] 1.1 在 SessionRuntime 的变更通知与列表先复现数值丢失，再保留首个 PTY 退出事实并提供可选摘要。验证重命名、零值、信号、重复事件、Sharing 撤销、重新启动成功与失败，更新架构说明，复核安全与本地数据边界。
- [ ] 1.2 在全部会话及终端状态的公开入口先复现同名检索失败和启动误报，再统一标签、列表和横幅说明，兼容 `failed` 与「失败」。验证无数值、已退出项只读、创建失败、选中与关闭，更新工作区、故障排查和开发验证矩阵。

## 2. 整体验收

- [ ] 2.1 检查真实 Windows Electron 的退出、重新唤起、按码选中和原位重启，核对浅深色、360/420 像素、键盘、焦点和操作命中。运行 `pnpm verify`、`pnpm test:e2e`、`pnpm format:check`、`pnpm docs:check`、`openspec validate show-session-exit-code --strict` 与 `git diff --check`，逐场景复核。
