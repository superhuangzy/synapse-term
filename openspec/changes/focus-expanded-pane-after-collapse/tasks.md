# Tasks

## 1. 折叠后的焦点和键盘输入

- [ ] 1.1 从工作区入口新增三窗格回归，确认关闭 C 后选错 A 能判红。按接管区域选择焦点，重跑验证 B 的高亮、活动标签、实际键盘焦点和首个字符只写入 B 一次。
- [ ] 1.2 覆盖反向关闭、接管区域有分屏或为空、单独关闭 Session 再收起、非焦点移除、取消、关闭失败和最后窗格复位。针对缺失行为先观察失败再修正，以定向自动化和实际重拆验证。同步工作区指南和测试矩阵，复查 CONTEXT、ADR、架构、安全及快捷键边界。

## 2. 整体验证

- [ ] 2.1 运行 `openspec validate focus-expanded-pane-after-collapse --strict`、`git diff --check`、`pnpm verify`（包含格式和文档链接）、`pnpm build` 及 `pnpm test:e2e`。核对窄窗、浅深色、确认与审批、真实 Electron 输入目标，记录平台限制。
