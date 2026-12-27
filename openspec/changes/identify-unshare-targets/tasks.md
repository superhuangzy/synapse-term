# Tasks

## 1. 核对取消共享的目标

- [ ] 1.1 先用设置组件测试复现同名按钮歧义，复用 Renderer 名称逻辑，验证短 ID、同尾冲突、顺序变化与全部会话回归。
- [ ] 1.2 用浏览器按无障碍名称和键盘只取消第二项，核对剩余按钮、共享标记和本地终端。同步首次共享指南与测试矩阵，核对术语、ADR 和 preload 边界。

## 2. 整体验证

- [ ] 2.1 验证窄窗、浅深色和真实 Electron 双终端，运行 pnpm verify、pnpm build、pnpm test:e2e、pnpm format:check、pnpm docs:check、openspec validate identify-unshare-targets --strict 与 git diff --check。
