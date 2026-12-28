# Tasks

## 1. 取消后的操作目标

- [ ] 1.1 先用浏览器复现点击遮罩后丢键，修复默认移焦，核对终端和查找首键仅投递一次，单窗格和分屏空态零写入。更新测试矩阵与快捷键参考的工作区说明。
- [ ] 1.2 先用浏览器复现设置和零会话取消失焦，按规格恢复原控件或后备目标。验证三种取消、选区续写、失效控件、审批超时与执行命令，补全快捷键参考及测试矩阵，核对术语、ADR、架构与安全边界。

## 2. 整体验收

- [ ] 2.1 运行 `openspec validate restore-focus-after-palette-cancel --strict`、`git diff --check`、`pnpm format:check`、`pnpm docs:check`、`pnpm verify`、`pnpm build` 和 `pnpm test:e2e`。用 Windows Electron 验证取消后输入去向，记录平台、宽窄窗口与浅深主题证据。
