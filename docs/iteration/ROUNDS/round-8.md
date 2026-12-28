# 第 8 轮过程记录

2026-12-28 16:09（北京时间）起，`auto/round-8`，轮初 `441a8b27346a5bd03f9c15fb050ff2703249161d`。核心流程提效 / 用户体验提升。重构间隔 3 轮，连续空轮 0/2，单项最多修复 3 次，自愈 0/15，AUTO_MERGE=false。

## P1 调研

- McClintock 负责同类终端中关闭唯一可见窗格后的切换与恢复，只写 `RESEARCH/round-8.md`。Codex 核对本项目关闭窗格、仅关闭 Session、空窗格接管、窗口重开以及后续首键的实际收件方。
- 轮前 Windows、Node 24.24.0，沿用[第 7 轮末](round-7.md)同一代码与依赖的测量。归档后 `pnpm verify` 退出 0，Vitest 820 通过、5 条件跳过，格式、88 份文档链接、Lint、类型通过。浏览器 77/3，真实 Electron 3/3。覆盖率 85.63/81.49/84.69/88.53%。Renderer 最大复杂度 55，重复 315/8978 行（3.51%）。构建 Main/preload/Renderer 253/29/1110 ms，JS/CSS 727983/541607 B。生产预览 Chromium 151、1280×720、5 个 Session，五次 FCP 复测中位数 64 ms。
- 16:15 · 重测静态指标和包体与上轮一致。本轮生产预览五次 FCP 为 272、104、84、88、76 ms，中位数 88 ms。仅显示 A，保留 B、C。确认「关闭窗格」后 B 自动接焦，x 只写入 B。仅关闭 A 的标签同样选 B。仅有 A 时关闭窗格后无写入。右侧是空窗格时，关闭左侧唯一绑定的 A 也会自动选择 B。
- 隔离 Windows Electron 与三个真实 Node PTY，先逐项核对启动行，再关闭唯一可见的 Alpha。Beta 收到 `probe_one`，按 Ctrl+2 后 Gamma 收到 `probe_two`。关窗再从第二次启动返回，两个 Session ID 均保留，自动选中 Beta，首行新输入可见，之前两行均未回放。页面和控制台错误 0。本地脚本见忽略目录 `.tmp-iteration/r8-real.mjs`。
- 在原有分屏中向右拆分，再按 Ctrl+W 仅关闭新 Session，焦点留在「收起空窗格」。Chromium 151 分别保留 1、2、3 个 Session，对照上一项、下一项、两条同名命令和「全部会话」共 15 次。保留三项时 Ctrl+Shift+Tab 后 x 写入第二项，命令面板「上一个会话」后写入第三项。保留两项时分别写入第一、第二项。正向都选首项。仅一项时双向快捷键均无效、面板禁用，「全部会话」可恢复该项。观察到的每次写入均为单个 x，页面与控制台错误 0。见 `.tmp-iteration/r8-choice.mjs`。
- `gh issue list --state all` 与 `gh issue view` 核对历史[导航讨论](https://github.com/superhuangzy/synapse-term/issues/17#issuecomment-6245172337)和[窗口决议](https://github.com/superhuangzy/synapse-term/issues/15#issuecomment-6231375476)。两项均以 NOT_PLANNED 关闭，早于分屏交付。原型提出的标签右邻优先和当前首个可交互项的选择有差异，不能将原型的标签规则直接套用到关闭窗格。未找到本项目误输入频率或用户偏好统计。
- 16:18 · 本轮 `pnpm build` 退出 0，Main/preload/Renderer 348/37/1670 ms，JS/CSS 文件名和字节数同上轮。另在空窗格比较查找、关闭、拆分、打开全部会话与命令面板。按 Ctrl+F 时未显示查找框，再按 Ctrl+2 时查找框出现，焦点却在终端，x 写入第二个 Session。其余 4 条在切换前后均无查找框。见 `.tmp-iteration/r8-empty-commands.mjs`，交 P5 评估。
- 16:23 · 浏览器给 B 开启 Sharing，再给隐藏的 B、C 发送不同标记。关闭唯一可见窗格 A 后，B 自动显示，提示数从 2 减至 1，B 的 Sharing 保留，先前和新收到的输出均可见。见 `.tmp-iteration/r8-sharing.mjs`。
- [调研报告](../RESEARCH/round-8.md)对照 Windows Terminal 1.25 与 GNU Screen 5.0.1。Codex 核对固定版 TabManagement.cpp、process.c 及 #17244、#19819、#7916 的原帖和修复记录。关闭后倾向最近使用或右邻的反馈均存在。Screen 的空白页支持下一项从头、上一项从尾，适用于显式切换。竞品键入去向缺实机数据。补明 #7916 实际未关闭标签。

P1 结果 DONE，Codex 验收通过。

## P2 收集

- 16:27 · P1 `5aa802c`，已核对 `round-8-p1`。格式、90 份链接与差异检查退出 0。OpenSpec 2.4.2 的 `context --json`、`list --json`、`list --specs --json` 和 `list --archived --json` 均退出 0。仓库内 spec-driven，17 份主规格、55 个已归档变更。文件传输与状态 0/49 和应用更新 15/17 两份在途变更未覆盖本轮目标。
- [REQ-006](../BACKLOG.md) 关联 [Close Pane](../../../openspec/specs/split-pane-layout/spec.md) 与[关闭确认](../../../openspec/specs/interaction-feedback/spec.md)。[上一轮设计](../../../openspec/changes/archive/2026-12-28-focus-expanded-pane-after-collapse/design.md)沿用无绑定时的初选，实现因而偏离空状态要求。已向用户说明冲突和实际首行去向。按生效条款交 P5，另查没有活动 Session 时的查找请求。
- 新增 1 项 [REQ-007](../BACKLOG.md)。[命令面板](../../../openspec/specs/command-palette/spec.md)与[工作区](../../../openspec/specs/desktop-terminal/spec.md)均已有入口。合并空窗格中上一项起点与只剩一项时的恢复场景，交 P3。复用已有的「全部会话」搜索、可见窗格定位及隐藏会话绑定，未发现需要独立入口的证据。

P2 结果 DONE，Codex 验收通过。

## P3 评审与规格

- 16:36 · P2 `064180a`，标签 `round-8-p2`。90 份链接、台账格式与差异检查通过。入选 REQ-007，变更 `select-session-from-empty-pane`。在已有分屏仅关闭右侧 Session 后可独立复现。保留一项时按数字键也能恢复，但同名命令在两项以上仍可能指向不同 PTY。采用「从标签首尾进入」，只处理显式切换。已有活动项时保持原有循环。焦点、绑定、身份与 Sharing 依照现行约定。细节见[需求池](../BACKLOG.md)。
- REQ-001 至 005 已交付。REQ-006 属于已生效条款的偏差。历史别名、工作目录和输出提示检索缺本地阻碍证据。自动按最近使用或右邻选标签会影响仅关闭标签与重开路径，历史原型缺少当前分屏验收证据。各项决策均可独立验证。
- 用户按[工作区指南](../../guides/terminal-workspace.md)与[快捷键参考](../../reference/shortcuts.md)选择目标，维护者按[测试矩阵](../../development/testing.md)验证焦点、切换与首键。现有「窗格」「隐藏会话」以及 ADR-0001、0004、0020、0022 适用。仅复用 Renderer 选择操作，沿用原架构及安全说明。
- Codex 按 CLI 指令核对提案、两份增量、设计和任务。工作区三个场景对应 1.2，面板两个场景对应 1.1，2.1 覆盖整体验收。`openspec status --change select-session-from-empty-pane --json` 报 isPlanningComplete=true，4/4 done。指定变更 `validate --type change --strict --no-interactive --json` 报 valid=true、issues 为空，`instructions apply` 报 ready、0/3，均退出 0。

P3 结果 DONE，Codex 开工验收通过。

## P4 显式切换

- P3 `ffa42f0`，已核对 `round-8-p3`。Codex 先在[命令目录](../../../apps/desktop/src/renderer/workspace/command-palette-items.test.ts)复现唯一可选项被禁用，抽取并修正原有选择逻辑，目录测试 29/29。再在[浏览器](../../../apps/desktop/e2e/workspace-geometry.spec.ts)复现唯一目标未接焦、三项中 x 写入第二项。两个入口共用 [adjacentSession](../../../apps/desktop/src/renderer/session-selection.ts)，同一命令的目标和可用性一致，定向 2/2。
- 生产预览 15 组切换全部符合预期。另测空列表、唯一活动项、终态只读、取消和长按 Enter。浅深色各 360×600、420×640、1280×720。命令名、原因和快捷键均可见，启用项选中背景下文字估算对比度浅色 14.61、深色 9.18。禁用原因受整项透明度影响，约 2.35 和 2.40，交 P5 核对。页面和控制台错误 0。[工作区指南](../../guides/terminal-workspace.md)指向[快捷键参考](../../reference/shortcuts.md)，[测试矩阵](../../development/testing.md)补首键与终态。沿用既有领域、ADR、架构及安全边界。
- Windows Electron 真实 PTY 验证唯一目标、三项首尾与循环切换，只有 Gamma 收到首行。浏览器确认窗格及三个 Session 的 ID、Sharing、历史与实时输出。证据在本地忽略目录 `.tmp-iteration/r8-{choice,choice-shared,matrix,real-choice}.mjs`、浅深色截图与 `r8-p4-*.log`。macOS、Linux 和读屏设备未实测。
- Standards · Copernicus 发现指南与参考重复，按 ADR-0022 改为操作提示和链接后复核通过。两个独立断言循环保留以定位失败，建议关闭。Spec · Nietzsche 核对两个增量、原分屏条款及只读终态，零项遗漏。自愈 2/15，含上述文档修订与浏览器辅助脚本误用 Electron API，改从标签和窗格核实后通过，各 1 次。
- 17:02 · `pnpm verify` 退出 0，Vitest 823/5，格式、Lint、6 包类型与 90 份文档链接通过。`pnpm build`、`pnpm test:e2e` 79/3、启用 `SYNAPSE_TERM_ELECTRON_E2E=1` 的三个 Electron 用例均退出 0。保留原 ConPTY、jsdom canvas 诊断。文档修改后复验格式、链接及 `git diff --check`。变更严格校验通过，4/4 规划和 3/3 任务完成，apply 为 all_done。

- 17:04 · 额外强制对 docs 运行 Prettier，三份指南、参考与测试文档在 P3 与当前均有原格式差异。保留原表格格式。项目 `pnpm format:check`、新增段落和独立台账检查通过。辅助对照脚本转义修正 1 次，自愈累计 3/15。

P4 结果 DONE，Codex 验收通过，REQ-007 已实现，待整轮验收。

## P5 缺陷修复

- P4 `f48b4cf`，已核对 `round-8-p4`。Galileo 复核实现及异步状态，Singer 复核焦点、主题和输入路径，Halley 复核命令面板的选择与执行。Codex 确认五项 P1，编写失败用例后修复。复现、排除一项夹具误报和现场验证见[问题清单](../P5-8.md)。
- FIX-012 按生效的 Close Pane 条款修复 REQ-006。关闭唯一窗格和空窗格接管时不再自动选择 B，窗口重开和仅关闭标签保留初选。FIX-013 限制新查找请求的目标。FIX-014 取消共享响应和初始列表延迟到达时尊重后续焦点。三种视口和浅深色共六组、真实 PTY、延迟拒绝和成功、订阅、重复按键与计时器通过。两位独立终审通过。
- 18:00 · 验收 REQ-007 的命令入口时，静止鼠标使列表走错 12/128 步，Enter 可误触 Sharing。FIX-015 改用移动事件，复测 0/128。鼠标按下也能触发执行，FIX-016 改在完成点击时运行，右键、中键、拖出、滚轮、触摸滑动、禁用均零调用。真实 Electron 用隔离用户目录、关闭的本机端点验证登记和撤销。Halley 复核通过。定向 Vitest 29 项、Playwright 5 项通过。
- 18:18 · 加入指针修复前 `pnpm verify` 828/5、浏览器 81/3 均通过。修改执行时机后，全量验证中 macOS 预设用例失败 1 项，旧用例只派发按下事件。保留该事件并验证此时零拆分，再完成点击并核对拆分方向、数量和 PTY 写入。单项和 Halley 复核通过。
- 自愈 12/15，剩余 3。FIX-012、013、014 各 1、1、2 次，FIX-015 修补及 5 px 内边距夹具修订共 2 次，FIX-016 修补和预设用例调整共 2 次，另有临时滚轮夹具把第八项预写成向下拆分，改用实际选择索引复验 1 次。加上 P4 的 3 次，未触发单项上限。
- [工作区指南](../../guides/terminal-workspace.md)向用户区分关闭标签与关闭窗格，[测试矩阵](../../development/testing.md)补输入目标和取消手势。[快捷键参考](../../reference/shortcuts.md)与实测一致。现有领域、架构、安全及 ADR 描述的 Session 身份、共享边界和跨包关系适用。对比度实测和后续 P2 线索登记为 [REQ-008](../BACKLOG.md)。
- 18:33 · Windows 顺序运行 `pnpm verify`、`pnpm build`、`pnpm test:e2e`、开启 `SYNAPSE_TERM_ELECTRON_E2E=1` 的三个 Electron 用例、`pnpm test:coverage`，退出码均为 0。Vitest 828/5、浏览器 83/3、Electron 3/3，语句、分支、函数、行覆盖率 85.72/81.66/84.76/88.57%。构建 309/46/1780 ms，JS/CSS 728369/541607 B。生产预览五次 FCP 280、112、64、68、56 ms。确认四种关闭路径的实测输入目标与文案一致。台账更新后 91 份 Markdown 链接、格式与差异检查通过。日志在 `.tmp-iteration/r8-p5-complete-*.log`。

P5 结果 DONE，Codex 验收通过。

## P6 重构复核

- 18:37 · P5 `80e9ed4`，核对 `round-8-p5`。第 7 轮 FIX-010、011 和本轮 FIX-014 都涉及迟到的聚焦请求，触发复核。生产代码由 [TerminalWorkspaceProvider](../../../apps/desktop/src/renderer/terminal/terminal-workspace.tsx) 在接到新请求时聚焦或翻页。另一条参数传递路径从 App 经分屏和窗格到 TerminalView，只有 [App 测试桩](../../../apps/desktop/src/renderer/app.test.tsx)使用。这条路径会在切换后把前一条翻页请求传到另一个 Session，测试可能误判。
- Codex 审查通过一项等价整理。先用真实 xterm 及 App 测试对照切换后的查询和翻页，再让测试桩注册当前终端，复用生产分派，删除重复转交的参数。保留空窗格用的 focusSignal、查询文本、实际翻页方向和订阅。仅涉及 Renderer 内部和夹具。回退点 `round-8-p5`，以切换、弹层关闭、焦点和查找行为等价为验收条件。
- 19:43 · Orca 重启后先查日志和进程。App 断言已跑完，切换后仍读到 `next`。Playwright 两项只有启动信息，进程已退出，补跑均通过。真实 xterm 跨窗格查找从 1/2、1/3 开始，揭示测试桩和生产分派的差异。重启中断后补跑及恢复命令转义更正各计一次，自愈 14/15，余 1。
- 19:46 · [App 测试桩](../../../apps/desktop/src/renderer/app.test.tsx)向工作区登记当前 DOM 终端，记录实际分派的翻页方向。活动对象只需 focus 和 step 两项能力。删除经过布局和窗格转发到 TerminalView 的两项闲置参数。输入框继续传递查询文本，空窗格仍可交接焦点。App、布局和终端三份 Vitest 共 50/50，类型检查通过。重构后[浏览器对照](../../../apps/desktop/e2e/terminal-continuity.spec.ts)仍为 2/2。
- 19:48 · 57 个 Renderer 生产文件，非空行 8998 → 8982，连续六行重复覆盖 315 → 311，重复率 3.50% → 3.46%。最高复杂度 55，键盘捕获函数 47。P5 至今生产 JS 728369 → 728178 B，CSS 541607 B。领域、架构、IPC 和用户操作按原约定验证。仅涉及 Renderer 私有参数，沿用现行 [Terminal search steps and focus](../../../openspec/specs/desktop-terminal/spec.md) 与 [测试矩阵](../../development/testing.md)。
- 19:55 · 中间版本 `pnpm verify`、构建通过，828/5。全量 Playwright 82 通过、3 跳过、1 失败。第 65 项从左侧唯一 Session 切回空窗格后立即按 Ctrl+Shift+Tab，x 零写入。失败快照中仍聚焦「收起空窗格」。保留 `.tmp-iteration/r8-p6-first-trace.zip` 与 P6 补丁，暂退至 `round-8-p5` 排查，同一项保留原断言。

## P5 补充复验

- 20:00 · Kepler 独立只读核对焦点窗格、快捷键与标签在一次切换中的状态，包含批量关闭、初选与重启的兼容性。Codex 在 P5 基础补接焦时标签断言。按 REQ-007 现有首尾规则及原分屏条款验收。
- 20:04 · [FIX-017](../P5-8.md) 在 P5 原版本上稳定读到接焦瞬间选错标签。Chromium 快速往返第 4 次读到空写入。布局焦点立即生效，活动 ID 在 effect 里延后更新。Kepler 确认既有 P1，建议删除副本。Codex 直接读取焦点窗格绑定，复用原初选和重启替换，测试矩阵补连续按键。一次修复，自愈 15/15，余 0。此前 P6 的补丁保留待验。
- 20:15 · Kepler 独立终审通过。定向 102 项、两条浏览器用例各三次通过。开发和生产各跑 29 组连续切换，均无标签偏差或首键缺失。`pnpm verify`、构建、浏览器、真实 Electron 均退出 0，828/5、83/3、3/3。构建 255/31/1270 ms，JS/CSS 728199/541607 B，57 文件 8983 行，重复覆盖 315 行，最高复杂度 55。日志 `.tmp-iteration/r8-rapid-all-*.log`。原主题与命令对比度问题仍按 REQ-008 处理。

P5 补充结果 DONE，Codex 验收通过。P6 按已审方案继续核对 TD-003。

## P6 复验

- 20:18 · 已核实补充提交 `bc505ab` 与 `round-8-p5-1`。以此为回退点，应用先前已审的 [TD-003](../TECH_DEBT.md) 七文件补丁。撤回这项整理时保留 FIX-017。生产端只通过工作区聚焦和翻页，测试桩替换终端渲染，保留同一分派与解绑路径。
- 20:28 · 顺序运行 `pnpm verify`、`pnpm build`、`pnpm test:e2e`、开启 `SYNAPSE_TERM_ELECTRON_E2E=1` 的三项 Electron 和 `pnpm test:coverage`，均退出 0。Vitest 828 通过、5 项因平台和可用 Shell 跳过，浏览器 83 通过、3 项另跑，真实 Electron 3/3。格式、链接、Lint、类型通过。语句、分支、函数、行覆盖率 85.70/81.63/84.74/88.55%。Windows ConPTY、jsdom canvas 诊断及 Vite 大块提示沿用轮前记录。
- 对照补充 P5，Renderer 57 文件、8983 → 8967 非空行，重复覆盖 315 → 311 行，3.51% → 3.47%，最大复杂度 55，键盘函数 47。构建 247/36/1080 ms，JS 728199 → 728008 B，CSS 541607 B。五次生产预览 FCP 为 316、148、92、60、68 ms，中位数较轮前 88 ms 增加 4 ms，单次测量有波动。
- `.tmp-iteration/r8-final-*.log` 记录生产预览 29 组首键与标签一致、6 组浅深色尺寸、输出和 Sharing。隔离 Windows Electron 12 次双向快速切换，接焦时选中标签与绑定始终一致，三个真实 PTY 验证隐藏输出和写入 Gamma。`node .tmp-iteration/prod.mjs fixed` 的四种关闭路径与预期一致，页面与控制台错误 0。macOS、Linux、硬件读屏和触控未实测。

P6 结果 DONE，Codex 验收通过。自愈 15/15，补丁一次应用通过。

## 整轮验收与归档

- 20:30 · P6 `9b6e32c`，核对 `round-8-p6-1` 和 `round-8-p6`。按 [REQ-007](../BACKLOG.md) 五个场景复核两种入口、0/1/多项、已显示与隐藏目标、终态和切换按键。REQ-006 按原分屏规格修复。完成 [FIX-012 至 FIX-017](../P5-8.md) 六项 P1，排除一项滚动夹具误报，P2 可读性问题交 REQ-008。
- 20:32 · `openspec status` 4/4、指定变更严格校验与 `instructions apply` 3/3、余 0。按仓库规则向 [command-palette](../../../openspec/specs/command-palette/spec.md) 和 [desktop-terminal](../../../openspec/specs/desktop-terminal/spec.md) 各追加一条要求，合计 5 场景、34 行。主规格严格 17/17，归档前全库 20/20。`openspec archive select-session-from-empty-pane -y --json` 返回[归档路径](../../../openspec/changes/archive/2026-12-28-select-session-from-empty-pane/tasks.md)和 `specsUpdated=false`，此前已同步。两份增量与主规格逐字核对通过，指定主规格各 1/1，归档后全库严格 19/19。两项在途任务仍为 0/49、15/17。
- 文档按职责核对指南、快捷键和测试矩阵。原术语与 ADR 沿用。20:33 复核格式、91 份 Markdown 链接、归档后引用和差异，均通过。Windows 验收采用 P6 同一代码版本的构建、覆盖率和端到端结果。

本轮交付 REQ-007、六项修复和 TD-003，连续空轮 0/2。下一轮检查方向键选择时能否看清执行目标和不可用原因。
