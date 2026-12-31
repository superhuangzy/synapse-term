# 总迭代报告

2026-12-28 02:45（北京时间）启动，完成第 11 轮后曾按用户要求停止。续跑第 12 至 14 轮后于 2026-12-31（北京时间）结束。14 轮均已验收，交付点为 `round-14-done`。从 `3d7c56c` 起共 109 个提交，含前 11 轮 82 个、换机交付 2 个、本次三轮 25 个。交付分支为本地 `master` 与 `auto/iteration`。各轮证据和平台限制见[迭代状态](STATE.md)。

## 第 1 轮 · `auto/round-1` · `round-1-done` · [过程与指标](ROUNDS/round-1.md)

- P1 [Windows Terminal 与 VS Code 调研](RESEARCH/round-1.md)及本地复现确认同名项难以辨认。
- P2 同名、ID 和状态线索合并为 [REQ-001](BACKLOG.md)，已有键盘浏览沿用原规格。
- P3 [设计](../../openspec/changes/archive/2026-12-28-identify-sessions-in-quick-switch/design.md)限制 ID 片段至少 4 位，只给同名项加标识。开工审查通过，目录线索待证。
- P4 `e6ee989` 交付检索和同名辨认。窄窗、浅深色、真实 Electron 双 PTY 通过。
- P5 发现并修复 1 项 P1，词尾 Σ 漏检会改变首个候选。1 个焦点误报。[复核与回归](P5-1.md) · `3f01e95`。
- P6 未触发，最大复杂度 83，重复率 3.54% → 3.53%。
- [工作区指南](../guides/terminal-workspace.md)与[测试矩阵](../development/testing.md)同步。[变更](../../openspec/changes/archive/2026-12-28-identify-sessions-in-quick-switch/tasks.md)已归档，desktop-terminal 严格校验通过。
- Vitest 794 → 802，浏览器 66 → 67，无回滚。[TD-002](TECH_DEBT.md) 跟踪轮初已有的两份规格警告。
- 连续空轮 0/2，下一轮核对多 Session 下的 Sharing 目标辨认与撤销。

## 第 2 轮 · `auto/round-2` · `round-2-done` · [过程与指标](ROUNDS/round-2.md)

- P1 [Live Share、Warp、Zellij 调研](RESEARCH/round-2.md)与真实双 PTY 核对显示同名撤销动作难以辨认。
- P2 合并为 [REQ-002](BACKLOG.md)，防连点等既有偏差转 P5。
- P3 [设计](../../openspec/changes/archive/2026-12-28-identify-unshare-targets/design.md)复用本地 ID 后缀规则，仅同名时扩展无障碍名称。开工检查通过。
- P4 `521c285` 支持按名称核对并键盘撤销目标，其他项仍共享。窄窗、浅深色与双 PTY 复验通过。
- P5 `85465e5` 修复 4 个 P1，覆盖重复提交、状态误报、重载旧快照与后台终端误输入。[证据](P5-2.md)
- P6 `0851c24` 整理过长的 MCP 条款，严格校验 15 → 17 份通过。重复率 3.53% → 3.52%。
- 同步词汇、共享指南、验证矩阵和失效边界。[变更](../../openspec/changes/archive/2026-12-28-identify-unshare-targets/tasks.md)已归档，settings-workspace 严格校验通过。
- Vitest 802 → 807，浏览器 67 → 68。无阻塞或回滚。
- 连续空轮 0/2，下一轮核对重命名、重排后如何按同一 Session 找回共享目标。

## 第 3 轮 · `auto/round-3` · `round-3-done` · [过程与指标](ROUNDS/round-3.md)

- P1 [VS Code、kitty 与 Zellij](RESEARCH/round-3.md)的改名行为，真实与模拟入口重现两项互换名称后误撤销。
- P2 关联 [REQ-002](BACKLOG.md)。新需求 0，存量 P1 一项。
- P3 NO-CANDIDATE。旧名称可能已被另一项复用，历史检索暂缓。
- P4 NO-CHANGE。沿用现行改名与逐项撤销要求。
- P5 `a75bc85` 修复 [FIX-006](P5-3.md)，设置按当前名称辨认，保持共享时间与 ID。
- P6 `fbaece7` 处理 [TD-001](TECH_DEBT.md)，键盘分派最高复杂度 83 → 40，Renderer 最高 83 → 55。
- [测试指南](../development/testing.md)补共享后改名核对。17 份主规格严格通过，本轮无待归档变更。
- Vitest 807 → 809，浏览器 68 → 68。无阻塞、回滚。
- 连续空轮 0/2，下一轮检查从快速切换取消后能否继续原来的终端任务。

## 第 4 轮 · `auto/round-4` · `round-4-done` · [过程与指标](ROUNDS/round-4.md)

- P1 [WezTerm、tmux](RESEARCH/round-4.md)的恢复路径。取消后保留原查找位置。
- P2 为 [REQ-001](BACKLOG.md) 补证，新增 0。
- P3 NO-CANDIDATE。已有明确的返回与继续查找按键。
- P4 NO-CHANGE。无待执行增量规格。
- P5 `2c94a81` 修复 [FIX-007、FIX-008](P5-4.md)，界面长按不再额外写入 ESC 或 CR。
- P6 同源问题触发评估。共享修补后无需额外分派层。
- [测试指南](../development/testing.md)补两条长按路径，主规格严格通过 17/17，无本轮归档项。
- Vitest 809 → 810，浏览器 68 → 69，真实 PTY 首个输入符合预期。无阻塞、回滚。
- 连续空轮 0/2，下轮核对后台新输出提示。

## 第 5 轮 · `auto/round-5` · `round-5-done` · [过程与指标](ROUNDS/round-5.md)

- P1 [tmux、kitty](RESEARCH/round-5.md)与三路真实 PTY 核实标记时机，20 项窄窗复现屏幕外提示。
- P2 新增 [REQ-003](BACKLOG.md)，合并已有的分屏和清除场景。
- P3 [设计](../../openspec/changes/archive/2026-12-28-surface-hidden-session-activity/design.md)保留总数、焦点和逐项规则，原入口提供数量说明。
- P4 `ffa62dd` 固定入口显示提示，窄窗、浅深色、无障碍树与真实终端通过。
- P5 [双轴复核](P5-5.md)补齐按键和关闭失败回归 `53c31a4`，产品缺陷 0，Windows 静默输入疑点已定位。
- P6 `e310e98` 合并同形样式，`8c2bce0` 和 `be8062d` 对齐两份在途增量。
- [指南](../guides/terminal-workspace.md)和[矩阵](../development/testing.md)同步。[归档](../../openspec/changes/archive/2026-12-28-surface-hidden-session-activity/tasks.md)后严格校验 19/19。
- Vitest 810 → 812，浏览器 69 → 70，真实 Electron 3/3。串行复验通过，无回滚。
- 连续空轮 0/2，下轮检查首次就绪提示与执行前提。

## 第 6 轮 · auto/round-6 · round-6-done · [过程与指标](ROUNDS/round-6.md)

- P1 对照外部 MCP 客户端首次观察流程并复现状态与 Share Text 顺序障碍。P2 合并为 REQ-004。
- P3 [设计](../../openspec/changes/archive/2026-12-28-clarify-first-execution-after-status/design.md)规定工具说明、not_ready 指引和 Share Text 先观察再请求执行。P4 交付 `06fd526`，P5 独立复核并修复规格范围边界 `f6c245d`。
- P6 复杂度最高值 55 → 55，重复率 3.52% → 3.52%，覆盖率同口径持平，记录 NO-CHANGE。
- REQ-004 已登记至 [能力索引](FEATURES.md)。主规格完成语义同步，[变更归档](../../openspec/changes/archive/2026-12-28-clarify-first-execution-after-status/tasks.md)后全库严格校验 19/19。
- `pnpm verify` 812/5、`pnpm docs:check` P5 时 83 份，归档和台账更新后复跑为 85 份。Build 通过、E2E 71/3、3 项 opt-in Electron 和 PowerShell PTY 1/1 通过。覆盖率 85.57/81.39/84.55/88.47%。归档后 pnpm verify 在 Node 26.14.0 下再次 812/5，ConPTY 曾输出一次 AttachConsole failed，最终 Vitest 退出通过。
- 自愈 4/15，连续空轮 0/2，无回滚。下一轮研究关闭活动 Session 后的分屏焦点与连续性。

## 第 7 轮 · `auto/round-7` · `round-7-done` · [过程与指标](ROUNDS/round-7.md)

- P1 [Windows Terminal 与 tmux 等五款产品](RESEARCH/round-7.md)的焦点选择，以及本地真实 PTY 的首键去向。
- P2 新增 [REQ-005](BACKLOG.md)，合并关闭窗格与收起空窗格两个入口。
- P3 [设计](../../openspec/changes/archive/2026-12-28-focus-expanded-pane-after-collapse/design.md)规定在接管区域先选左侧或上方窗格，开工检查通过。
- P4 `025109d` 交付折叠后的焦点与输入目标。真实 Electron、窄窗和浅深色验证通过。
- P5 `e74ca58` 修复三项 P1，覆盖重复按键和弹层优先级。隐藏 Session 初选分歧登记为 REQ-006。[复核](P5-7.md)
- P6 `416ecf0` 复核同源按键问题，NO-CHANGE。捕获函数复杂度 48 → 47，重复率 3.52% → 3.51%。
- [工作区指南](../guides/terminal-workspace.md)与[测试矩阵](../development/testing.md)已对齐。[变更](../../openspec/changes/archive/2026-12-28-focus-expanded-pane-after-collapse/tasks.md)归档后全库严格校验 19/19。
- Vitest 812 → 820，浏览器 71 → 77，真实 Electron 3/3。无产品回滚或阻塞。
- 连续空轮 0/2。下轮复核唯一可见窗格关闭后隐藏 Session 是否应自动接收输入。

## 第 8 轮 · `auto/round-8` · `round-8-done` · [过程与指标](ROUNDS/round-8.md)

- P1 [Windows Terminal 与 GNU Screen](RESEARCH/round-8.md)对照，本地发现关闭窗格后隐藏 Session 收到首键。
- P2 复核 [REQ-006](BACKLOG.md)，新增 REQ-007。上一个会话的两种入口分别选中第二项和末项。
- P3 [设计](../../openspec/changes/archive/2026-12-28-select-session-from-empty-pane/design.md)按标签首尾选择，唯一可选项可恢复。两个增量开工检查通过。
- P4 `f48b4cf` 统一快捷键和命令面板的目标。15 组操作及三路真实 PTY 验证通过。
- P5 `80e9ed4`、`bc505ab` 修复六项 P1，覆盖隐藏会话误写、异步抢焦、误执行与快速切换丢键。[复核](P5-8.md)
- P6 `9b6e32c` 复核重复聚焦请求，App 测试和生产共用分派。重复率 3.51% → 3.47%，最大复杂度 55。
- [快捷键](../reference/shortcuts.md)、[工作区指南](../guides/terminal-workspace.md)与[测试矩阵](../development/testing.md)已同步。[变更](../../openspec/changes/archive/2026-12-28-select-session-from-empty-pane/tasks.md)归档后全库严格校验 19/19。
- Vitest 820 → 828，浏览器 77 → 83，真实 Electron 3/3。P6 补丁暂存后恢复，六阶段均通过。
- 连续空轮 0/2。下轮核对命令面板的选中指示、提示和禁用原因。

## 第 9 轮 · `auto/round-9` · `round-9-done` · [过程与指标](ROUNDS/round-9.md)

- P1 [Windows Terminal、VS Code 与用户反馈](RESEARCH/round-9.md)对照。本地复现禁用项与零结果仍提示执行。
- P2 合并 [REQ-008](BACKLOG.md)，自定义配色下搜索与空结果文字难以辨认，交 P5。
- P3 [设计](../../openspec/changes/archive/2026-12-28-clarify-command-palette-selection/design.md)将提示与可用性绑定，保留搜索焦点。三个场景开工检查通过。
- P4 `9070aa7` 增加选中轮廓，显示可读的禁用原因。浅深色 360×600 和 Windows Electron 125% 缩放通过。
- P5 `d5aa3e5` 修复一项 P1，搜索文字与背景配对，中灰回退最低 4.608:1。排除一项异步夹具误报。[复核](P5-9.md)
- P6 `5b74f6a` 周期复核，面板聚焦调用降到一次。开发与生产各 15 组对照通过。
- [快捷键](../reference/shortcuts.md)和[测试矩阵](../development/testing.md)已对齐。[变更](../../openspec/changes/archive/2026-12-28-clarify-command-palette-selection/tasks.md)归档后全库严格校验 19/19。
- Vitest 828 → 829，浏览器 83 → 86，真实 Electron 3/3，最大复杂度 55。六阶段均通过。
- 连续空轮 0/2。下轮核对设置和工作区取消命令面板后的焦点与首键。

## 第 10 轮 · `auto/round-10` · `round-10-done` · [过程与指标](ROUNDS/round-10.md)

- P1 [Windows Terminal、VS Code 与键盘用户反馈](RESEARCH/round-10.md)。本地 30 组对照复现设置和遮罩取消后失焦。
- P2 合并到 [REQ-009](BACKLOG.md)，补充设置控件失效、空窗格与零会话的恢复路径。
- P3 [设计](../../openspec/changes/archive/2026-12-29-restore-focus-after-palette-cancel/design.md)明确取消目标和审批优先级。九个场景、三项任务检查通过。
- P4 `114f96a` 恢复原选区或当前窗格。Windows 125% 缩放下，真实双 PTY 的首键投递正确。
- P5 `1487a22` 修复一项 P1。快速关闭 PowerShell 超时由 3/3 降至 0/3。排除一项焦点误报。[复核](P5-10.md)
- P6 `fe673a9` 复核覆盖率与资源，NO-CHANGE。重复率 3.47% → 3.46%，最大复杂度 55。
- [快捷键](../reference/shortcuts.md)与[测试矩阵](../development/testing.md)同步。[变更](../../openspec/changes/archive/2026-12-29-restore-focus-after-palette-cancel/tasks.md)归档后全库严格校验 19/19。
- Vitest 829 → 830，浏览器 86 → 90，真实 Electron 3 → 4 项通过。Windows 宿主残留见 [TD-005](TECH_DEBT.md)。
- 连续空轮 0/2。下轮核对非零退出后的状态提示、同名 Session 检索与重新启动。

## 第 11 轮 · `auto/round-11` · `round-11-done` · [过程与指标](ROUNDS/round-11.md)

- P1 [同类终端调研](RESEARCH/round-11.md)核实 Windows Terminal、VS Code 与 WezTerm 的适用行为，真实 PowerShell 的 7/23 退出均被界面误报为启动失败。
- P2 将当前窗口、重开窗口、同名辨认和恢复证据合并到 [REQ-010](BACKLOG.md)，保留本地 PTY 边界。
- P3 [设计](../../openspec/changes/archive/2026-12-30-show-session-exit-code/design.md)通过八场景、三任务检查。首次退出事实沿既有摘要进入 Renderer，保留原值和中文查询，重启按完整 ID 操作。
- P4 `3b3b6f5` 让用户按已确认的退出码找到目标，再主动重新启动或关闭。真实 Windows、浅深色、360/420/1280 像素、长数值、7/70 前缀、重命名与窗口重开均有专项证据。
- P5 `ad18a01` 修复一项 P1，失败后关闭错误提示归焦名称框。三项回归先红后绿，另补审批优先组合，真实 Main 的超长名称拒绝和有效重试通过。两方复核通过，遗留两项 P2。[缺陷复核](P5-11.md)
- P6 `c4f1898` 因同源弹层问题复核，NO-CHANGE。重复率 3.46% → 3.45%，最高复杂度仍为 55。生产 FCP 中位数 68 → 84 ms，额外同机对照未完成，保留归因缺口。
- 文档对齐架构、终端工作区、故障排查与测试矩阵，词汇和 ADR 继续适用。[变更](../../openspec/changes/archive/2026-12-30-show-session-exit-code/tasks.md)在 2026-12-30 归档，只同步一个主规格要求和八个场景，其余正文逐字一致，全库严格校验 19/19。
- 最终 Node 24.24.0 下 `pnpm verify`、构建、浏览器与真实 Electron 通过。Vitest 838/5，浏览器 90/5，后者五项真实 Electron 另验通过，覆盖率 85.81/81.64/84.92/88.69%。自愈实际累计 20/15，辅助验证超额及失败如实记录。
- 连续空轮 0/2，本轮完成后停止。

## 第 12 轮 · `feat/iteration-round-12` · `round-12-done` · [过程与指标](ROUNDS/round-12.md)

- 用户可从「全部会话」打开总览，在终端旁持续观察多个 Session，组合新输出、Sharing、PTY 状态和原查询，核对 ID 后选择和处理，列表继续保留。默认关闭，窄窗改在上方滚动，关闭恢复空间。[操作指南](../guides/terminal-workspace.md#持续查看会话总览) · [浅色窄窗](../evidence/round-12-light360-session-overview.png) · [深色宽窗](../evidence/round-12-dark1280-session-overview.png)
- P1 [调研](RESEARCH/round-12.md)以本地 20 项、两后台输出流程及一手产品资料补证，历史导航完整宽度是最强反对依据。P2 收集 REQ-011，并将 REQ-012 留到下一轮独立研究，建立两 feat 一 fix 的[路线图](ROADMAP.md)。
- P3 `23ce203` 通过三项要求、12 场景、四任务和独立评审，P4 `30ed551` 交付完整流程。主规格只追加三项要求，其余正文保持，[变更已归档](../../openspec/changes/archive/2026-12-30-add-session-overview/tasks.md)，全库严格校验 19/19。
- P5 `a415d03` 独立规范审查零硬违规、规格零偏差，独立 41 项回归与空窗格首键路径通过。没有新增 P0/P1，既有两项 P2 和 POSIX 可恢复期限差异继续留稳定性轮。[复核记录](P5-12.md)
- P6 `27fafc1` 先补两项公开组件护栏，再抽取共同无事件展示。选择、菜单、完整 ID 和键盘分派保留原位置，独立等价复核通过。同口径重复行 114 → 99、重复率 0.90 → 0.78%，最大复杂度仍为 55。回滚点 `a415d03`。
- 最终 Node 24.24.0 下单测 852/6、完整浏览器集合分进程 102/6，Linux Electron 双同名 Node PTY 专项 1/0。覆盖率 85.76/81.60/84.90/88.58%，格式、104 份链接、Lint、类型、构建通过。生产 FCP 中位 280 → 196 ms，属于同机短样本，不宣称性能优化。
- 当前证据为 Linux Renderer 和真实 PTY 专项。Windows/macOS 正式 Shell 发现、系统焦点与平台验收，容器 namespace 限制和实体读屏仍未补齐。PRIMARY 跨 context 的原用例分进程保留全部断言通过，永久测试隔离留稳定性轮。
- 过程自愈下界至少 42/15，超额与辅助脚本错误如实保留，未重置轮号。连续空轮 0/2，继续第 13 轮。

## 第 13 轮 · `feat/iteration-round-13` · `round-13-done` · [过程与指标](ROUNDS/round-13.md)

- P1 `0e5af0f`、P2 `26b1949` 结合[调研](RESEARCH/round-13.md)与 20 项走查核实非连续选择，沿用 REQ-012。
- P3 `6231cea` 通过三项要求九个场景。P4 `78f3d1e`、`fd11271` 交付多选、固定确认与失败恢复。三次确认减为一次，未选的 17 项均保留。
- P5 `6f2e527` 补正[清单范围](P5-13.md)，真实七 PTY 覆盖新增同名项、左右锚点、取消和全部关闭。P6 `11d422a` 合并为单一提交入口。
- [变更归档](../../openspec/changes/archive/2026-12-30-close-selected-sessions/tasks.md)后全库严格校验 19/19。单测 867/6、浏览器 108+1 通过、条件跳过 7 项，Linux Electron 专项 2/2。连续空轮 0/2，下一步为设置与标签栏联合验收。

## 第 14 轮 · `feat/iteration-round-14` · `round-14-done` · [过程与指标](ROUNDS/round-14.md)

- P1 `bcc76a5` 对照 Windows Terminal、Warp、VS Code 与[本地走查](RESEARCH/round-14.md)。P2 `082f3f1` 将导航、预览和切回目标归入 REQ-013。
- P3 `a3b9a5d` 通过[两份增量的设计](../../openspec/changes/archive/2026-12-30-refine-settings-and-session-tabs/design.md)。P4 `04a1ace`、`bee1a7f`、`22deb7d` 交付常驻分类、有效预览、同名后缀和整项滚动，1280px 下完整标签从 3 个增至 5 个。
- P5 `5a1d04d` 修复[三项 P1](P5-14.md)，覆盖错误栏遮挡、失败草稿及缩放滞后。P6 `22dde91` 统一更新操作判断，更新组件复杂度 56 → 35。2,594 组状态等价，回滚点为 P5。
- 工作区指南、设置参考与测试矩阵已同步，无新增领域术语或 ADR。[归档](../../openspec/changes/archive/2026-12-30-refine-settings-and-session-tabs/tasks.md)后全库 19/19。单测 880/6、浏览器 126+1 通过、7 项条件跳过，Linux Electron 专项 2/2。连续空轮 0/2，按用户指定范围停止。

## 跨轮交付

| 需求 | 证据与决策 | 已交付结果与追溯 |
| --- | --- | --- |
| REQ-001 | 同名列表复现与第 1 轮产品对照 | 名称、状态和 ID 包含检索，同名可区分后缀，`e6ee989`，回归见[能力索引](FEATURES.md) |
| REQ-002 | 两个同名共享目标及互换名称复现 | 按当前名称和 ID 后缀撤销目标，`521c285`、`85465e5`、`a75bc85` |
| REQ-003 | 隐藏第 20 项持续输出的固定入口缺口 | 全部会话入口提示隐藏新输出数，`ffa62dd`、`53c31a4` |
| REQ-004 | 状态查询与首次执行前提的项目对照 | 工具说明、Share Text 与指南明确先 observe，`06fd526`、`f6c245d` |
| REQ-005 | 分屏折叠后首键去向的真实 PTY 复现 | 接管区域优先左侧或上方窗格，`025109d`、`e74ca58` |
| REQ-006 | 关闭唯一可见窗格后隐藏项误收输入 | 保留空窗格等待显式选择，`80e9ed4` |
| REQ-007 | 快捷键与命令面板在空窗格选中目标分歧 | 按标签首尾选回已有会话，`f48b4cf`、`bc505ab` |
| REQ-008 | 选择、禁用原因与自定义色对比度实测 | 当前选择与执行条件可读，`9070aa7`、`d5aa3e5`、`5b74f6a` |
| REQ-009 | 设置、工作区、零会话下取消面板复现 | 恢复原控件选区或当前终端，`114f96a`、`1487a22` |
| REQ-010 | 同名本地 PTY 7/23 退出及窗口重开复现 | 按可靠非零退出码辨认与筛选，`3b3b6f5`、`ad18a01` |
| REQ-011 | 20 项后台输出发现、选择后继续观察的本地流程及一手对照 | 默认关闭的可选总览、元数据与查询筛选和按 ID 处理，`30ed551`、`27fafc1` |
| REQ-012 | 三次确认及新增同名项误关复现 | 跨筛选勾选、核对固定清单、只重试未完成项，`fd11271`、`6f2e527`、`11d422a` |
| REQ-013 | 桌面分类滚失、预览字号不变及窄窗标签裁切 | [设置与同名标签](FEATURES.md#req-013--调整设置并辨认目标标签)，`04a1ace`、`bee1a7f`、`5a1d04d`、`22dde91` |

每项需求的原始证据、规格归档和回归入口见[需求池](BACKLOG.md)与[能力索引](FEATURES.md)。目录、命令历史和历史恢复仍缺少本项目的必要性证据，复查条件沿需求池记录。

## 跨轮指标

| 完成轮次 | Vitest 通过 | 浏览器通过 | Renderer 最高复杂度 | 重复率 |
| --- | --- | --- | --- | --- |
| 轮前 | 794 | 66 | 83 | 3.54% |
| 1 | 802 | 67 | 83 | 3.53% |
| 2 | 807 | 68 | 83 | 3.52% |
| 3 | 809 | 68 | 55 | 3.52% |
| 4 | 810 | 69 | 55 | 3.52% |
| 5 | 812 | 70 | 55 | 3.52% |
| 6 | 812 | 71 | 55 | 3.52% |
| 7 | 820 | 77 | 55 | 3.51% |
| 8 | 828 | 83 | 55 | 3.47% |
| 9 | 829 | 86 | 55 | 3.46% |
| 10 | 830 | 90 | 55 | 3.46% |
| 11 | 838 | 90 | 55 | 3.45% |
| 12 | 852 | 102 | 55 | 0.78% |
| 13 | 867 | 109 | 55 | 0.76% |
| 14 | 880 | 127 | 51 | 0.69% |

第 14 轮与第 13 轮生产构建在同一 Chromium 进程中交替测量，FCP 中位数分别为 154 与 156 ms。覆盖率、构建耗时、产物字节数和每次测量见[同机复核](ROUNDS/round-14.md#p6-实施与验收)。

第 12 轮在新的 Linux 环境测量，轮初为单测 837/6。重复率口径为 Renderer 全部源文件含样式并排除测试，轮前 0.65%、P4 0.90%、轮后 0.78%，不能与历史仅 TS 文件百分比直接比较。完整浏览器集合分进程运行，正式平台缺口继续保留。[同机指标](ROUNDS/round-12.md#p4-同机指标)与[P6 最终指标](ROUNDS/round-12.md#p6-实施与验收)分别记录。

第 11 轮完整前后数据见[过程记录](ROUNDS/round-11.md)。覆盖率按语句/分支/函数/行从本轮 85.67/81.52/84.72/88.54% 变为 85.81/81.64/84.92/88.69%。Main/preload/Renderer 构建从 295/31/1180 ms 变为 265/38/1200 ms，JS/CSS 从 728396/541714 B 变为 728644/541714 B。生产首屏为同浏览器、视口与 Session 数的五次中位数，68 → 84 ms，跨日期与冷启动会影响短样本，当前缺少同机历史构建对照。

## 遗留项与验证缺口

| 项目 | 影响与当前证据 | 后续核实条件 |
| --- | --- | --- |
| TD-005 | Windows 自然退出与早关后可能累积 conhost，退出应用后清零 | 待上游受支持的关闭接口提供清理，再验自然退出、静默、早关、普通关闭 |
| P5-11 等待反馈 P2 | 重启已禁用防重，缺少进行中文案与 `aria-busy` | 按现行异步操作约定复核同一按钮请求及失败重试 |
| P5-11 共享窗口 P2 | 静态复核发现 Session 退出后窗口仍可能显示旧 Share Text，Main 已撤销 Sharing | 实测共享请求等待与窗口已打开两种退出时序 |
| FCP 归因 | 中位数增加 16 ms，同机历史构建比较脚本未产出数据 | 固定运行环境对比前后构建，保留采样 |
| 平台与硬件 | 当前实机以 Windows 为主，macOS、Linux、实体读屏设备验证欠缺 | 对应系统复核快捷键、输入法、权限、终止与读屏 |
| POSIX 关闭期限 | 2 秒强制终止可能晚于默认 1 秒确认期限 | 在忽略 SIGTERM 的真实进程中验证迟到退出和重试 |

在途文件传输 0/49、应用更新 15/17 保留原状态。第 11 轮自愈实际 20/15，超额涉及辅助工具链、独立审查和新增验证脚本，逐项过程已记录。最后一次归档比对脚本的转义错误在移动前修正，语义比对与全库严格校验均成功。

## 停机说明

用户要求完成当前一轮后停止，最终完成第 11 轮并把六阶段提交和归档汇总快进到本地 `auto/iteration`，在汇总点打 `round-11-done`。交付采用原有本地轮次分支流程，AUTO_MERGE=false。后续续跑从[状态文件](STATE.md)与本轮遗留项恢复，累计编号接第 12 轮。

上述为第 11 轮的历史停机记录。本次已按用户授权完成第 12 至 14 轮。按本地直接合并的安排，以 `round-14-done` 快进本地 `master`，远端同步 `auto/iteration` 和本次三轮的标签。独立 Pilot 工作区改动保留。停止原因是用户指定的交付范围已完成，未开启第 15 轮。
