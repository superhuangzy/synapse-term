# Tasks

## 1. 固定入口汇总

- [x] 1.1 在「全部会话」入口用浏览器回归复现屏幕外的提示无法发现，再接入已有标记集合。验证连续输出只计一次，悬停、无障碍描述和总数正确，浏览取消保留，查看与移除逐项清除，直接终端输入和焦点正常。
- [x] 1.2 同步终端工作区指南和测试矩阵。复核术语、ADR、架构及安全边界，按指南在浅深色、360 和 420 像素及常规窗口核对提示可见性、按钮命中、快捷键、重载与真实 Electron 的多 Session 输出，保留截图证据。

## 2. 整体验证

- [x] 2.1 运行 `openspec validate surface-hidden-session-activity --strict`、`pnpm verify`（含格式与文档）、`pnpm build`、`pnpm test:e2e` 与 `git diff --check`。逐条核对规格和差异，记录退出码及环境例外。
