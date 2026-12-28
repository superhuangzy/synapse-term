# 第 11 轮过程记录

2026-12-29 00:57（北京时间）起，`auto/round-11`，轮初 `4a39b5503eb8c9dbbe78e1fc85254e15f6eac7e8`。方向为核心流程提效 / 用户体验提升。每 3 轮复核重构，连续空轮 0/2，单项最多自愈 3 次，每轮预算 15，AUTO_MERGE=false。

## P1 调研

- 00:57 · 第 10 轮标签和两个分支均指向 `4a39b55`。从干净的集成分支继续，`git ls-remote` TLS 握手失败，改用 `gh api repos/superhuangzy/synapse-term/branches/master` 确认远端 `3d7c56c`。GitHub 十个历史问题均已关闭。沿用[同一版本基线](round-10.md)。Windows、Node 24.24.0、pnpm 10.28.1，OpenSpec 2.4.2。Vitest 830/5，浏览器 90/4，真实 Electron 4/4，覆盖率（语句/分支/函数/行）85.67/81.52/84.72/88.54%。格式、97 份链接、Lint 和类型通过。Renderer 57 文件、8983 非空行、重复 311 行（3.46%），最大复杂度 55、键盘 47。Main/preload/Renderer 295/31/1180 ms，JS/CSS 728396/541714 B。Chromium 151 生产预览 1280×720、5 个 Session、五次 FCP 中位 68 ms。
- 00:58–00:59 · [REQ-010](../BACKLOG.md)。独立研究员 Mendel 启动返回 403，未写文件。改派 CodeBuddy 全新只读上下文比较同类终端的非零退出、启动失败、查看与重新启动。只获取公开原帖和一手资料，输出一份 Markdown 供总控核实。Codex 对照状态源、同名多 Session 及重开窗口的本地行为，另查 [TD-005](../TECH_DEBT.md) 的上游进度。含远端校验改道，自愈 2/15。

- 01:02 · 最小状态断言复现。给 `getSessionAvailability` 传入 `failed`，显示「终端启动失败」。依次核对 Renderer 误判、摘要缺少退出码、重开窗口状态陈旧。已说明 [Terminal Failure States](../../../openspec/specs/desktop-terminal/spec.md) 的退出枚举与现有非零状态差异。修正本地检索路径与正则，GitHub PR 的大响应改用字段投影，自愈 5/15。
- 01:05、01:08 · `node .tmp-iteration/r11-exit.mjs` 和 `node .tmp-iteration/r11-same.mjs` 各退出 1，均为预期红灯。隔离 Electron 用同名 PowerShell 在出现提示符并打印标记后退出。0/7/运行、23/7/运行各一组。真创建失败未增加条目。首组 7 被报成启动失败，第二组 23、7 的标签、全部会话与横幅均无法按退出码区分，搜 `FAILED` 得两项。关窗后以第二个实例唤起，列表状态相同，原输出已释放。按完整 ID 选中第二项再重新启动，新 ID 占原位，另两个 ID 正确，控制台错误 0。
- 01:10–01:14 · CodeBuddy 独立研究退出 0。Codex 复核 Windows Terminal 1.25.3551.0 和 VS Code 1.151.1 源码、WezTerm 文档的默认值变更、四份原帖与项目 #17，限定各产品适用范围。查明 Windows 资源问题涉及不同退出路径，相关上游 PR 均在审。[调研报告](../RESEARCH/round-11.md)

P1 结果 DONE。Codex 验收通过，重开窗口并非触发条件，误报与缺少退出数值均已复现。
