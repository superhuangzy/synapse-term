# 第 11 轮过程记录

2026-12-29 00:57（北京时间）起，`auto/round-11`，轮初 `4a39b5503eb8c9dbbe78e1fc85254e15f6eac7e8`。方向为核心流程提效 / 用户体验提升。每 3 轮复核重构，连续空轮 0/2，单项最多自愈 3 次，每轮预算 15，AUTO_MERGE=false。

## P1 调研

- 00:57 · 第 10 轮标签和两个分支均指向 `4a39b55`。从干净的集成分支继续，`git ls-remote` TLS 握手失败，改用 `gh api repos/superhuangzy/synapse-term/branches/master` 确认远端 `3d7c56c`。GitHub 十个历史问题均已关闭。沿用[同一版本基线](round-10.md)。Windows、Node 24.24.0、pnpm 10.28.1，OpenSpec 2.4.2。Vitest 830/5，浏览器 90/4，真实 Electron 4/4，覆盖率（语句/分支/函数/行）85.67/81.52/84.72/88.54%。格式、97 份链接、Lint 和类型通过。Renderer 57 文件、8983 非空行、重复 311 行（3.46%），最大复杂度 55、键盘 47。Main/preload/Renderer 295/31/1180 ms，JS/CSS 728396/541714 B。Chromium 151 生产预览 1280×720、5 个 Session、五次 FCP 中位 68 ms。
- 00:58–00:59 · [REQ-010](../BACKLOG.md)。独立研究员 Mendel 启动返回 403，未写文件。改派 CodeBuddy 全新只读上下文比较同类终端的非零退出、启动失败、查看与重新启动。只获取公开原帖和一手资料，输出一份 Markdown 供总控核实。Codex 对照状态源、同名多 Session 及重开窗口的本地行为，另查 [TD-005](../TECH_DEBT.md) 的上游进度。含远端校验改道，自愈 2/15。

- 01:02 · 最小状态断言复现。给 `getSessionAvailability` 传入 `failed`，显示「终端启动失败」。依次核对 Renderer 误判、摘要缺少退出码、重开窗口状态陈旧。已说明 [Terminal Failure States](../../../openspec/specs/desktop-terminal/spec.md) 的退出枚举与现有非零状态差异。修正本地检索路径与正则，GitHub PR 的大响应改用字段投影，自愈 5/15。
- 01:05、01:08 · `node .tmp-iteration/r11-exit.mjs` 和 `node .tmp-iteration/r11-same.mjs` 各退出 1，均为预期红灯。隔离 Electron 用同名 PowerShell 在出现提示符并打印标记后退出。0/7/运行、23/7/运行各一组。真创建失败未增加条目。首组 7 被报成启动失败，第二组 23、7 的标签、全部会话与横幅均无法按退出码区分，搜 `FAILED` 得两项。关窗后以第二个实例唤起，列表状态相同，原输出已释放。按完整 ID 选中第二项再重新启动，新 ID 占原位，另两个 ID 正确，控制台错误 0。
- 01:10–01:14 · CodeBuddy 独立研究退出 0。Codex 复核 Windows Terminal 1.25.3551.0 和 VS Code 1.151.1 源码、WezTerm 文档的默认值变更、四份原帖与项目 #17，限定各产品适用范围。查明 Windows 资源问题涉及不同退出路径，相关上游 PR 均在审。[调研报告](../RESEARCH/round-11.md)

P1 结果 DONE。Codex 验收通过，重开窗口并非触发条件，误报与缺少退出数值均已复现。

## P2 收集

- 01:16 · P1 `e86a055`、`round-11-p1` 已核对。沿用 [REQ-010](../BACKLOG.md)，新增编号 0，合并实时与重开窗口两条证据。误报交 P5 跟踪。区分同名非零项并按退出码检索是新增体验，交 P3 决策，交付后 P5 复查已有契约与故障排查说明。[TD-005](../TECH_DEBT.md) 交 P6 复审。
- `openspec context/list` 核对本仓库 17 份主规格及归档。文件传输 0/49 的操作终态、应用更新 15/17 的退出清理各有独立要求。终端生命周期、快速切换、受限 preload、Sharing 与小窗格沿用现行约定。第 2 轮后领域术语和 ADR 未改动。终端退出状态供本机辨认，用户操作见[工作区](../../guides/terminal-workspace.md)与[故障排查](../../guides/troubleshooting.md)，运行时维护者核对[架构](../../architecture/architecture.md)与[验证矩阵](../../development/testing.md)。

P2 结果 DONE。Codex 验收通过。

## P3 评审与规格

- 01:17 · P2 `fcf54b5`、`round-11-p2` 已核对。选 [REQ-010](../BACKLOG.md)。只纠正文案改动最少，但用户无法凭 7 与 23 辨认目标。ID 后缀在已知 ID 时才有用，回看输出受窗口限制。目录索引、预览、自动重启与回放暂缓。依次核实数值出处、信号与缺值、重开窗口、旧查询和操作对象，决定沿用本地既有摘要与状态说明；错配或影响 Sharing 则撤回。检索表达式修正一次，自愈 6/15。
- 01:18–01:21 · `show-session-exit-code` 仅修改 desktop-terminal 的 Terminal Failure States，保留原两场景，新增六场景。明确非零值允许 `failed`，颜色、生命周期及共享撤销依据原契约。复用现有领域术语和 ADR-0001、0013、0014、0020、0022。可选摘要无需迁移。任务 1.1 核实 SessionRuntime 变更通知、重命名与重新列出；1.2 核实状态和全部会话；2.1 核实真实窗口、窄窗及全套回归。受影响文档见 P2。
- Codex 检查本仓库 `spec-driven` 的 proposal、specs、design、tasks 正文与依赖。`openspec status --change show-session-exit-code --json` 规划 4/4，`validate --type change --strict --no-interactive` 有效且零问题，`instructions apply` 为 ready、0/3。跨层数据由 Codex 实现，P5 另交独立复核。

P3 结果 DONE。Codex 验收通过。
