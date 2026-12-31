# 轮次索引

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

- P1 [Windows Terminal、VS Code 与 WezTerm](RESEARCH/round-11.md)对照，真实同名 PowerShell 的 7/23 退出复现启动失败误报。
- P2 合并 [REQ-010](BACKLOG.md)，覆盖当前窗口、重开窗口与按码选回目标，新增编号 0。
- P3 [设计](../../openspec/changes/archive/2026-12-30-show-session-exit-code/design.md)仅提供可靠的本地非零退出码，八场景、三任务开工检查通过。
- P4 `3b3b6f5` 交付退出说明和检索，保留旧查询、首次退出事实与重启对象。窄窗、浅深色及真实 Windows 通过。
- P5 `ad18a01` 修复 [FIX-020](P5-11.md)，重命名失败后消错可继续编辑。记录两项 P2，排除一项异常事件注入误报。
- P6 `c4f1898` 复核同源焦点问题，NO-CHANGE，最高复杂度 55，重复率 3.46% → 3.45%。
- 文档对齐架构、工作区、故障排查和测试矩阵。[变更](../../openspec/changes/archive/2026-12-30-show-session-exit-code/tasks.md)归档后全库严格校验 19/19。
- 指标为 Vitest 830 → 838、浏览器 90 → 90、真实 Electron 4 → 5，FCP 中位 68 → 84 ms，归因待核实。自愈累计 20/15。
- 连续空轮 0/2。按用户要求完成本轮后停止。

## 第 12 轮 · `feat/iteration-round-12` · `round-12-done` · [过程与指标](ROUNDS/round-12.md)

- P1 [多 Session 调研](RESEARCH/round-12.md)和 20 项本地流程确认持续查看与组合筛选障碍，保留历史导航宽度反证。
- P2 新增 REQ-011 总览，REQ-012 集中管理留后续，建立两轮 feat、一轮 fix 的[路线图](ROADMAP.md)。
- P3 `23ce203` 通过三要求、12 场景、四任务规格与独立开工审查。
- P4 `30ed551` 交付默认关闭的总览，持续观察、筛选、按 ID 选择及复用操作形成完整流程。
- P5 `a415d03` 两轴独立复核通过，无新增 P0/P1，保留两项旧 P2、POSIX 期限及平台限制。
- P6 `27fafc1` 共用无状态列表展示，重复率 0.90 → 0.78%，复杂度保持 55，独立等价复核通过。
- 文档同步工作区、架构与测试矩阵，[变更已归档](../../openspec/changes/archive/2026-12-30-add-session-overview/tasks.md)，全库严格校验 19/19。
- 同机单测 837 → 852、浏览器 90 → 102，真实 Linux Electron 新专项 1/0，FCP 中位 280 → 196 ms 不作优化归因。过程自愈下界至少 42/15，偏差保留。
- 连续空轮 0/2，下一步第 13 轮调研集中管理的目标集合、确认和部分失败恢复。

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
