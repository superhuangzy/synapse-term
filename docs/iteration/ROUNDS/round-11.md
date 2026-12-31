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

## P4 实现与验收

- 01:22–01:25 · `round-11-p3` 对应 `828b3f5`。按 `instructions apply` 的 4 份文件依序实施。1.1 先在 [SessionRuntime 的公开接口](../../../packages/session-runtime/src/session-runtime.test.ts)触发退出 7 后重复通知 23，原版 16 通过、1 失败，变更事件缺 `exitCode: 7`。Codex 用首次退出事实代替标志，只向本地失败摘要映射可信数值。[Actor](../../../packages/terminal-service/src/session/session-actor.ts)、Manager、Runtime 62/62，撤销 Sharing、IPC、preload 和依赖 47/47，运行时类型与受影响文件格式退出 0。验证信号、非数值、零退出、重命名、重启失败与成功。[架构](../../architecture/architecture.md)已同步；权限和运行期范围符合现行安全与数据边界。

- 01:26–01:32 · 1.2 [状态](../../../apps/desktop/src/renderer/session-status.test.ts)、[检索](../../../apps/desktop/src/renderer/sessions/all-sessions-popover.test.tsx)两项测试先红。缺值被报成启动失败，「退出码 7」未命中。共享的状态说明显示退出事实并保留错误色，筛选同时使用中文状态和原值。含工作区、创建失败和重启测试 64/64。已同步[会话指南](../../guides/terminal-workspace.md#找到已有-session)、[故障排查](../../guides/troubleshooting.md)和[开发验证](../../development/testing.md)。[列表、标签、终态入口](../../../apps/desktop/src/renderer/sessions/all-sessions-popover.tsx)沿用预加载摘要。`pnpm build`、P1 两组原实测及 `r11-pick.mjs` 退出 0。按 7 选中，重开窗口再选，重启只替换第二项，按 23 点击并关闭第一项，运行中的第三项保持原 ID。三组控制台错误 0。
- 01:33–01:35 · `.tmp-iteration/r11-matrix.mjs` 隔离浏览器夹具给现有 Mock 注入同名、无数值和长整数，在浅深色 360×600、420×640、1280×720 下核对 7 和 70 的包含查询、方向键、确认前后 ID、空筛选、键盘焦点与已退出项字符零写入。标签与列表为红色点，列表状态、后缀和横幅文字最低对比度分别 5.53、13.58 和 5.91。长值 −2147483648 在提示条内完整，窄窗按原样省略末尾文字。列表数值和后缀无横向溢出，逐组核实 6 个关闭按钮和横幅两按钮命中。截图与日志 `.tmp-iteration/r11-*`。修正检索路径、三条命令参数、测试脚本的隐藏输入框和遮罩下按钮定位，自愈 12/15。

- 01:35–01:43 · 2.1 完成。`pnpm verify` 退出 0，格式、99 份文档链接、Lint 和类型通过，Vitest 834 通过、5 跳过。浏览器 `pnpm test:e2e` 90 通过、4 跳过，另设 `SYNAPSE_TERM_ELECTRON_E2E=1` 单跑 Electron 4/4 通过。再次运行格式、文档、指定变更严格校验与 `git diff --check` 均为 0。测试日志中 jsdom Canvas 提示与 node-pty 子进程 `AttachConsole failed` 在第 10 轮亦可见。控制台宿主回收另见 [TD-005](../TECH_DEBT.md)。
- 01:37–01:41 · CodeBuddy 用两份独立只读上下文复核从 `round-11-p3` 到工作树的 11 份交付文件。`.tmp-iteration/r11-p4-{review.diff,standards.log,spec.log}` 与实际差异核对一致。Standards 无硬违规，两项维护建议。中文短状态用于兼容旧查询，长状态用于显示，按使用情境保留。Actor 可报告真实零值，是否包含在本地失败摘要由唯一的 `toSummary` 控制。Spec 未发现遗漏、越界或错误。已验证前缀碰撞、本地数值校验与窗口重开，浏览器截图和真实多窗口检查为本轮专项证据。

- 01:44 · `pnpm test:coverage` 退出 0，语句 85.69%、分支 81.58%、函数 84.79%、行 88.56%。`show-session-exit-code` 规划 4/4、任务 3/3、状态 `all_done`、严格校验有效。8 个场景逐项有证据，日志 `.tmp-iteration/r11-{s1,s2,p4}-*.log`。实机为 Windows，macOS 和实体读屏设备待验证。

P4 结果 DONE，已实现，待整轮验收。Codex 验收通过。

## P5 缺陷复核

- 2026-12-30 18:47 · Orca 重启后先核实分支与 `round-11-p4` 均为 `3b3b6f5`，工作区干净。先收集已经完成的 `r11-p5-race.log` 与 CodeBuddy `r11-p5-lifecycle.log`，沿用结果。11 条正常重启时序各一次请求，退出 23、失败保留、弹层焦点、长按与切换首键正确，错误零。旧快照重放按误报记录。独立复核指出重命名失败后消错抢焦的既有 P1，及退出后共享窗口旧状态的 P2。
- 18:51 · Codex 在完整 App 与真实 xterm 路径增加三项消错回归，原版 3 项均因终端接焦而失败。只在 WorkspaceOverlays 复用现有 ref 与覆盖层保护，三入口先归焦名称框再清除错误。含关闭、重启和审批的定向测试 89/89。新增待决审批组合验证，超时后回到名称框。重启等待反馈按 P2 记录。[缺陷与遗留](../P5-11.md)
- 18:52–19:00 · 重启后的默认 Node 为 26.14.0，早期定向结果单列。用 pnpm 为当前任务取得仓库要求的 Node 24.24.0，后续命令在该进程 PATH 下运行。独立审查首次达到 22 轮上限，收窄读取范围后在全新只读上下文完成，结论通过。审查建议的审批组合已补回归。`.tmp-iteration/r11-p5-focus-review-final.log`。
- 18:56–19:00 · 新增 Electron 用例先遇到前一条直接 preload 创建关闭留下的 Renderer 条目，再遇到新建窗口漏确认。用例现先启动独立应用生命周期并完成实际创建，断言保持完整。真实分屏、静默关闭与三入口重命名 3/3 通过，Main 拒绝 129 字名称、后续字符留在名称框、取消与有效重试均正确。MCP 与窗口生命周期在同一代码版本另各 1 项通过。
- 自愈更正 · 前次辅助正则纠正使累计为 13。本次 Windows 通配检索纠正、nvm 缺失后的工具链改道、独立复核轮数上限及两次新增 E2E 步骤纠正使累计 18，超过原 15 次预算 3 次。预算已用尽时仍继续修正新增验证步骤，属于本轮过程偏差。收尾继续验证已通过的修复并归档，随后按用户要求停机。
- 19:04–19:06 · 最终 `pnpm verify` 退出 0，格式、100 份 Markdown 链接、Lint、类型和 838/5 全量测试通过。`pnpm test:e2e` 退出 0，浏览器 90 通过、5 项 Electron 跳过，真实 Electron 的三份场景文件另行验证共 5 项通过。jsdom Canvas 与 node-pty AttachConsole 提示沿用前轮。指定变更严格有效，任务 3/3、`all_done`、剩余 0，全库严格校验 20/20。`git diff --check` 退出 0。

P5 结果 DONE。修复 1 项 P1，记录 2 项轻微偏差，排除 1 项异常事件注入误报。Codex 验收通过。

## P6 重构评估

- 19:07 · `round-11-p5` 已核对为 `ad18a01`。第 11 轮未到三轮周期，[FIX-020](../P5-11.md)与第 7 轮 FIX-010 均涉及错误提示消失后的弹层归焦，触发同源评估。Codex 核对现有终端覆盖层检查、审批和共享窗口的 active effect。名称框重新接焦已由 P5 最小修复及四条回归覆盖。统一全部弹层所有权会扩大既有交接范围，当前收益不足，P6 记 NO-CHANGE。
- 同口径 Renderer 指标为 57 文件、9003 非空行、重复 311 行、3.45%。轮初为 8983 行、311 行、3.46%。最大单函数复杂度保持 55，键盘捕获保持 47。依赖与构建配置无差异。[TD-005](../TECH_DEBT.md)仍等待受支持的上游清理接口，避免依赖私有字段和退出后 PID。
- `pnpm test:coverage` 退出 0，838 通过、5 跳过，语句/分支/函数/行为 85.81/81.64/84.92/88.69%。此前工程与 UI 门禁对应同一代码和依赖，P6 只记录评估。最终空闲构建 Main/preload/Renderer 为 265/38/1200 ms，JS/CSS 为 728644/541714 B，轮初为 295/31/1180 ms、728396/541714 B。
- 生产预览沿用 Chromium 151.0.7922.34、1280×720、5 个 Session、5 次采样。FCP 为 292、132、84、72、76 ms，中位 84 ms，历史轮初为 68 ms。四条关闭路径与首键去向正确，控制台错误零。额外同机历史构建对照脚本因路径反斜线语法失败，未产生比较数据，保留 `.tmp-iteration/r11-final-fcp-compare.log`。FCP 差异的归因仍待核实。该辅助失败使自愈累计 19/15，停止追加验证脚本返工。

P6 结果 NO-CHANGE。现有修复与门禁有效，指标及额外比较的缺口已如实记录。Codex 验收通过。

## 整轮验收、文档与归档

- 19:12 · `round-11-p6` 已核对为 `c4f1898`。逐项对照 P3 的提案、设计、八场景和三任务，P4–P5 的实现与回归证据符合本轮边界。P4 的 Standards/Spec 双轴和 P5 的独立只读复核通过。P6 仅读取与记录，沿用最终工程门禁。
- 按项目 `openspec-sync-specs`、`openspec-archive-change` 及当前 CLI 的 repo-local 根核对。规划产物 4/4、任务 3/3、状态 all_done，全库严格 20/20。读取当前 archive 指引和 specs rules，四项归档指引均适用，逐项对照 canonical 文档、差异与验证。
- 主规格只同步 Terminal Failure States。比较增量与合并块全文相同，八场景齐备，移除该块后前后正文逐字一致。首次比较命令的转义导致语法错误，移动前改用字符串边界后通过，实际自愈累计 20/15。desktop-terminal 主规格和指定变更严格校验通过，`git diff --check` 退出 0。
- 核实源、目标的绝对路径与 archive 父目录，目标尚不存在后移动。[归档目录](../../../openspec/changes/archive/2026-12-30-show-session-exit-code/tasks.md)保留 `.openspec.yaml` 与四类产物。归档后全库严格 19/19，主规格 17 份、活动变更 2 份。文件传输 0/49、应用更新 15/17。
- 退出码的长期说明位于架构、终端工作区、故障排查与开发验证，P5 的失败归焦纳入开发验证矩阵。CONTEXT、ADR、安全、数据边界和快捷键经影响检查沿用现行约定。需求池改为已验收并指向归档，能力索引、轮次索引、状态和累计报告同步。

换机交付按仓库 UI 评审约定保留两份既有 Mock 截图。[浅色 420×640 的退出码筛选](../../evidence/round-11-light420-exit-code.png) · [深色 360×600 的终态提示](../../evidence/round-11-dark360-exit-banner.png)

整轮结果 DONE。P1–P6 均通过。第 11 轮含六个阶段提交和一个汇总提交，累计 7 个，起始主线后累计 82 个。干净工作区快进集成到 `auto/iteration`，在汇总点标记 `round-11-done`。按用户要求本轮完成后停止，连续空轮 0/2。
