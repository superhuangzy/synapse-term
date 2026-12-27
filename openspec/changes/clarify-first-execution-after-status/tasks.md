# Tasks

## 1. 外部客户端与用户提示

- [x] 1.1 在 SDK 工具清单和未验证环境的状态响应中分别先复现缺少观察步骤，再更新两处指引及工具参考。验证观察先于两种启动、执行上下文 ID 的传递、只读停止条件、零写入和现有缺参、过期与撤销响应。
- [x] 1.2 先用 Share Text 同目录测试和浏览器回归复现顺序错误，再修正步骤、连接指南与测试矩阵。核对只读核对、普通执行、交互启动、冲突后重新观察、预览和复制一致，600px 高度下浅深色键盘与管理动作可用。

## 2. 整体验证

- [x] 2.1 核对 CONTEXT.md、ADR-0015/0017/0018/0023、架构和安全文档，运行 `pnpm verify`、`pnpm docs:check`、`pnpm build`、`pnpm test:e2e` 和隔离真实 Electron 的三档审批模式复验。运行 `openspec validate clarify-first-execution-after-status --strict`、`git diff --check`，检查与文件传输草案重叠的场景。

## Workflow follow-up

- 整轮验收后同步主规格、归档并复验。
