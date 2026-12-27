# Tasks

## 1. 工作区筛选与目标辨认

- [x] 1.1 在 AllSessionsPopover 先写失败用例再扩展筛选，验证 ID 大小写、空白、短词边界、可见状态、原查询和候选失效。同步工作区指南并按指南操作。
- [x] 1.2 先用组件与工作区 E2E 复现同名碰撞和行关闭歧义，再实现后缀与无障碍名称。验证筛选前后一致、按 ID 切换、关闭确认和取消、焦点及零 PTY 输入。更新工作区指南与测试矩阵。
- [x] 1.3 在 360、420 和常规宽度检查长名称、状态与提示、浅深色的可读性和控件命中，复核已有术语、ADR、架构、安全与快捷键约束，运行 `pnpm docs:check`。

## 2. 集成验证

- [x] 2.1 运行 `openspec validate identify-sessions-in-quick-switch --strict`、`pnpm verify`（含 `pnpm format:check`）、`pnpm build`、`pnpm test:e2e` 与 `git diff --check`，逐项核对结果与场景。
