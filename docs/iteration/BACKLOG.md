# 需求池

## REQ-011 · 持续查看并处理多 Session 工作区

**用户体验与工作流 · 第 12 轮已验收** · [一手研究与本地证据](RESEARCH/round-12.md) · [迭代安排](ROADMAP.md) · [已归档变更](../../openspec/changes/archive/2026-12-30-add-session-overview/proposal.md)

- 用户保留多个有不同输出、Sharing 和 PTY 状态的 Session，想在继续使用终端时观察其他对象，按状态缩小范围，核对 ID 后处理并继续观察。当前 20 项、2 项后台输出的浏览器复现中，「有新输出」查询为零，选中后列表关闭。终态文字和退出码检索已经存在，不将其算作新能力。
- 候选为默认关闭的可选会话总览，保留顶部标签和原全部会话入口。组合全部、新输出、已共享、运行中、已结束条件与现有文本/ID 搜索，复用现有切换、重命名、Sharing、并排及关闭操作。宽窗放在侧边，窄窗使用上方有限高度区域，关闭恢复原面积。
- 最强反对理由为历史导航决议优先完整终端宽度。方案采用用户主动打开、随时关闭、无持久化，避免改变默认工作区。尚无使用频率、采用率或真人耗时数据。进入 P3 前需明确筛选变化后的候选、焦点、操作对象与响应式边界。
- 归属为 `desktop-terminal`，关联 `split-pane-layout`、`interaction-feedback` 与已有 Sharing 约束。不修改 Session、Main、preload、PTY、MCP 或持久化语义。用户指南、工作区测试矩阵及架构 Renderer 职责按需同步。
- 验收完整流程为 20 项中发现 B/C 新输出，筛选并明确显示 B 后只清除 B，列表仍可操作且 C 保留。覆盖同名、ID、终态、键盘、候选消失、分屏、关闭取消/失败、浅深色与窄窗，后台终端无误输入。

实现 `30ed551`，共同展示重构 `27fafc1`，独立规范与规格复核通过。三个新增要求、12 场景、四项任务已同步主规格并归档，最终单测 852/6、浏览器分进程 102/6、真实 Linux Electron 专项 1/0。[能力入口](FEATURES.md#req-011--持续观察并处理多个-session)与[整轮记录](ROUNDS/round-12.md)保留具体条件、截图及正式平台缺口。

## REQ-012 · 按明确选择集中管理 Session

**工作流 · 第 13 轮已验收** · [路线图](ROADMAP.md) · [本轮一手研究](RESEARCH/round-13.md) · [规格与设计](../../openspec/changes/archive/2026-12-30-close-selected-sessions/design.md)

第 13 轮从总览清理明确勾选的项，保留其他运行中及已共享 Session。已有全部及左右关闭的确认时点单独回归，沿用原有范围定义。

- 本轮浏览器任务已补证，20 项中仅清理非连续的 2、5、8，保留结束项 3、当前运行项 11 与 Sharing 项 15。逐项菜单和三次确认可以完成，尚无一个待处理集合供统一核对。没有测量真人频率或耗时，不宣称原任务完全不可完成。[实际步骤](ROUNDS/round-13.md#本地任务证据)
- 候选完整流程为显式进入逐项选择、跨查询保留并显示隐藏选择数、按 ID 固定确认、取消保留、逐项结果、失败集合再次确认。清空和退出选择只改 Renderer 临时状态，不建立 Sharing、不查看或关闭 Session。全选、按筛选直接关闭、自动清理终态、批量 Sharing 和持久分组均不纳入本轮建议。
- 最强反对理由为现有逐项及范围路径可用，第三种选择状态增加认知和误关风险。P3 必须将勾选与当前 Session、键盘候选分离，给出全部目标清单，动态移除不替换 ID。若窄窗或隐藏选择无法解释清楚，应暂缓该交互。
- 归属 `desktop-terminal`，依赖既有 `interaction-feedback`、`terminal-sessions` 与 Sharing 边界。不增加 preload、Main、MCP、Session 生命周期或依赖。受影响正式文档为终端工作区与测试矩阵，架构、CONTEXT 和 ADR 按最终实际变更复查。
- 历史固定全部/左右目标的差距已在隔离真实 Electron 复现，独立交本轮 P5，以既有确认契约及原采纳记录判断。它不计入新增能力数量，不改变任意选择仍需 P3 的状态。[差距与影响](ROUNDS/round-13.md#历史决议差距)

已交付 `fd11271`，确认范围补正 `6f2e527`，统一提交 `11d422a`。20 项中一次确认清理第 2、5、8 项，七个真实 PTY 按固定 ID 验收。[验收与截图](FEATURES.md#req-012--按清单关闭多个-session)

## REQ-013 · 优化设置与工作区标签栏

**用户体验 · 第 14 轮已验收** · [路线图](ROADMAP.md) · [一手资料与走查](RESEARCH/round-14.md) · [设计](../../openspec/changes/archive/2026-12-30-refine-settings-and-session-tabs/design.md)

从工作区进入设置、定位分类和外观选项、调整并核对效果，返回工作区后仍可从密集标签中识别和切换目标。以桌面和窄窗的真实界面走查为起点，分两棵工作树准备，在同一任务下验收设计一致性、可达性与键盘操作。不得改变 Session、Sharing、更新和设置保存语义。

设置 `bee1a7f` 与标签 `04a1ace` 已联合验收。1280×720 首屏可完整查看 5 个标签，360×600 可直接核对三种模式和实际预览。修复保存失败后的焦点、失败配色草稿及缩放预览，更新操作通过等价复核。四项要求八个场景已同步，[任务已归档](../../openspec/changes/archive/2026-12-30-refine-settings-and-session-tabs/tasks.md)。[操作与验收](FEATURES.md#req-013--调整设置并辨认目标标签) · [本轮记录](ROUNDS/round-14.md)

## REQ-001 · 在「全部会话」找到正确的同名终端

**用户体验与可访问性 · 已交付**

第 1 轮 `identify-sessions-in-quick-switch` 已验收，见[入口与回归](FEATURES.md)。[方案决策](../../openspec/changes/archive/2026-12-28-identify-sessions-in-quick-switch/design.md) · [增量场景](../../openspec/changes/archive/2026-12-28-identify-sessions-in-quick-switch/specs/desktop-terminal/spec.md)

- 在多个同名 Shell 间工作的用户只能逐个切换核对或预先重命名。用户拿着审批卡片中的 Session ID，或想找列表中显示「终端启动失败」的项，也无法用这两条线索缩小范围。
- [本地复现](ROUNDS/round-1.md)和[同任务对照及原帖](RESEARCH/round-1.md)指向同一结果。历史[导航讨论](https://github.com/superhuangzy/synapse-term/issues/17#issuecomment-6245172337)有类似设想，轮初只有名称、终端类型和 PTY 原值能匹配。缺少误选率数据。
- 归属为 [desktop-terminal](../../openspec/specs/desktop-terminal/spec.md) 的全部会话选择，兼顾[交互反馈](../../openspec/specs/interaction-feedback/spec.md)的宽度与确认要求。用户入口见[终端工作区](../guides/terminal-workspace.md)，验证见[工作区回归矩阵](../development/testing.md)。
- 验收应在同名、同类型、同状态下让用户辨认并选择指定 ID，保住旧查询、退出项、空结果、候选消失、输入法和取消归焦。增加标识会占用窄窗空间，需实际检查。

## 已有能力与暂缓线索

- 方向键浏览、Enter 确认、Escape 取消以及新输出标记已有[工作区规格](../../openspec/specs/desktop-terminal/spec.md)，继续回归。即时预览会改变焦点和提示状态，暂缓该方案。
- 同名 Shell 可有相同目录，目录和命令也不属于现有摘要。缺少必须引入这类数据的本地证据。若用户无法凭已有线索辨认目标，再收集脱敏操作步骤。

## REQ-002 · 按按钮名称辨认要取消共享的 Session

**可访问性 · 已验收** · [identify-unshare-targets](../../openspec/changes/archive/2026-12-28-identify-unshare-targets/design.md) · [第 2 轮](ROUNDS/round-2.md) · `521c285`、`85465e5`

- 用键盘和读屏软件管理同名 Session 时，逐行读出完整 ID 才能核对对象。两个「取消共享」动作在按钮列表中同名。[真实 Electron 复现](ROUNDS/round-2.md) · [产品对照](RESEARCH/round-2.md)
- 希望单独听到按钮名称时就能核对目标，提交后只撤销该 Session 的 Sharing。现有[设置规格](../../openspec/specs/settings-workspace/spec.md)规定逐项撤销。REQ-001 覆盖工作区快速切换，设置中还没有同等的辨认线索。
- 双击重复请求、术语时点和 [TD-002](TECH_DEBT.md) 的用途占位交 P5。云端共享、按参与者管理和自动授权超出本机边界。工作区和设置已有共享标识与清单，缺少另建列表的依据。

第 3 轮追查改名后的撤销动作。[同类产品原帖](RESEARCH/round-3.md)与[两个入口复现](ROUNDS/round-3.md)支持按当前名称辨认，继续按 ID 操作。工作区、共享信息窗口已显示当前名称，设置读出历史名称的偏差转 FIX-006。重命名不改变登记时间。历史别名搜索缺少当前 ID 检索失效的证据，待出现无法凭 ID 或当前名称定位的实际反馈再评审。

## REQ-001 · 第 4 轮补证

[取消切换](RESEARCH/round-4.md)后要找回原输出搜索的用户已有 [Ctrl/Cmd+F](../reference/shortcuts.md) 入口。[实测](ROUNDS/round-4.md)保留 Session、搜索词和第 2 处命中，指针经过其他行也保留键盘候选。现行取消归焦约定可预测，直接跳回上一个输入框会改变下一键接收者。若有用户报告无法恢复查询或命中位置，再核对路径。

## REQ-003 · 在固定入口发现屏幕外隐藏会话的新输出

**交互与可访问性 · 已验收** · [第 5 轮](ROUNDS/round-5.md) · [surface-hidden-session-activity](../../openspec/changes/archive/2026-12-28-surface-hidden-session-activity/design.md) · `ffa62dd`、`53c31a4`、`e310e98`

- 同时观察多个后台任务时，当前标签保持焦点，想知道是否需要去看其他 Session。在 420×640 的 20 项工作区，只有第 20 项收到输出时，标签标记和列表里的标记都位于初始可视区之外。需定期水平滚动或打开列表逐项浏览。[复现](ROUNDS/round-5.md) · [tmux #5599 与 kitty #5881](RESEARCH/round-5.md)
- [现行规格](../../openspec/specs/desktop-terminal/spec.md)要求逐项标记并在显示时清除。固定入口仅显示 Session 总数。希望无需滚动即可感知后台活动，保留逐项标记、顺序和焦点。查看一项后其他项仍应可察觉。
- [隐藏会话与新输出提示](../../CONTEXT.md)已有定义。依赖原工作区实时状态。[终端工作区](../guides/terminal-workspace.md)和[测试矩阵](../development/testing.md)需核对。现有搜索定位名称、ID 和状态，按提示检索的实际使用频率未知。

## REQ-004 · 从首次状态查询找到可用的执行前提

**外部客户端流程 · 已交付** · [第 6 轮](ROUNDS/round-6.md) · [一手对照](RESEARCH/round-6.md) · [clarify-first-execution-after-status 设计](../../openspec/changes/archive/2026-12-28-clarify-first-execution-after-status/design.md) · [生效规格](../../openspec/specs/mcp-session-sharing/spec.md)

- 已连接内嵌 MCP Server 的外部客户端收到 `not_ready`。只有工具清单或这条响应时，用户希望知道下一次只读调用、如何核对现场，以及普通命令或交互启动需要的入参。现需另读[工具参考](../reference/mcp-tools.md)或先触发错误再重试。
- [实际流程](ROUNDS/round-6.md)两种启动都缺执行上下文。两个状态入口指向执行，Share Text 先写执行、再写观察。GitHub MCP 的 #191 和 Playwright MCP 的 #1797 提供同类障碍，本项目的发生率未知。
- [mcp-access](../../openspec/specs/mcp-access/spec.md)、[ADR-0018](../adr/0018-mcp-execution-context-guard.md)已要求先观察。第 6 轮将完整步骤落实到工具描述、只读响应与 Share Text，主规格已同步，变更已归档。先观察再提交的普通执行和交互启动、只读停止条件、失效拒绝、等待和撤销均纳入回归。
- [文件传输草案](../../openspec/changes/add-terminal-file-transfer-and-status/specs/mcp-session-sharing/spec.md)已区分输出可用与失同步，当前恢复顺序仅覆盖前者。状态里自动补发 ID 与[观察边界](../adr/0017-mcp-share-boundary-output-history.md)冲突。第 6 轮 P5 已核对连接指南、运行时提示和草案边界并修正，详见[复核记录](P5-6.md)。

## REQ-005 · 折叠当前窗格后接着在补位区域操作

**用户体验与键盘操作 · 已交付** · [本地复现](ROUNDS/round-7.md) · [同任务对照与原帖](RESEARCH/round-7.md) · [补位范围决策](../../openspec/changes/archive/2026-12-28-focus-expanded-pane-after-collapse/design.md) · [验收场景](../../openspec/changes/archive/2026-12-28-focus-expanded-pane-after-collapse/specs/split-pane-layout/spec.md)

- 同时操作 A（左）、B（右上）、C（右下）时，关闭 C 或收起它留下的空窗格，想在刚扩大到右侧的 B 继续输入。原实现将下一键交给 A，需点击 B 或按 Ctrl+Alt+→ 纠正。Windows 真实 PTY 和浏览器记录确认了目标，偏好频率未知。
- [分屏规格](../../openspec/specs/split-pane-layout/spec.md)已同步接管区域接焦的要求及五个场景。[交互反馈](../../openspec/specs/interaction-feedback/spec.md)约束确认、失败和审批优先级。实现 `025109d`，补正 `e74ca58`，见[工作区指南](../guides/terminal-workspace.md)与[测试矩阵](../development/testing.md)。
- 以接管区域选焦点，嵌套时优先左侧或上方，现有方向键可改选其他目标。相比最近使用顺序，此选择可从布局直接判断，避免额外维护活动历史。浏览器与真实 Electron 验证首键和首行命令。另验空窗格、取消、失败、保留已移走的焦点及重拆。

## REQ-006 · 关闭唯一可见窗格后辨认下一次输入的目标

**输入目标与规格一致性 · 第 8 轮已修复并验收** · [第 7 轮复核](P5-7.md) · [关闭窗格](../../openspec/specs/split-pane-layout/spec.md) · [原设计](../../openspec/changes/archive/2026-12-13-add-split-pane-layout/design.md)

- Windows Chromium 生产预览中只显示 A，B 和 C 仍在运行。确认「关闭窗格」预告「工作区将显示其他会话」。关闭 A 后自动绑定并聚焦 B，下一键 `x` 只写入 B。只关闭 A 的标签也选 B。只有 A 一个 Session 时，关闭后无终端绑定，`x` 零写入。
- 生效规格要求关闭最后一个窗格回到单窗格空状态。该条款以可见窗格计数，修复前确认文案和复位路径以是否还有 Session 为准。REQ-005 的新增规则适用于有接管区域的布局。已复核关闭唯一可见窗格、仅关闭标签、空窗格接管与重开窗口各自的绑定和恢复入口。
- 直接显示其他会话可少一次选择。实测未显式选择目标时会直接写入隐藏会话。为此保留空窗格，允许借助 REQ-007 一次切换。保留未关闭的 Session、Sharing 与实时输出。
- [第 8 轮复现](ROUNDS/round-8.md)中真实 PTY 收到首行，浏览器还清除了被自动显示的会话的新输出提示。关闭最后窗格已有空状态约定。P5 验证确认后普通输入零写入、显示其余标签、显式选择才接焦，同时回归空窗格接管、取消与失败、仅关闭标签及 UI 重开。空窗格按查找的延迟生效问题见 FIX-013。
- [FIX-012 至 FIX-014](P5-8.md) 已按生效规格区分关闭窗格和关闭标签。空窗格等待显式选择。若隐藏会话的状态变化触发初选、首键误写或取消与失败改变绑定，按[回归矩阵](../development/testing.md)复查。

## REQ-007 · 从空窗格按上一项或下一项选回会话

**键盘体验 · 第 8 轮已交付** · [本项目 15 组操作](ROUNDS/round-8.md) · [同任务对照](RESEARCH/round-8.md) · [命令目录](../../openspec/specs/command-palette/spec.md) · [终端键盘](../../openspec/specs/desktop-terminal/spec.md)

- 从分屏里的空窗格继续工作时，用户想用一次「上一个会话」切到末项。保留三项时，命令面板选第三项，同名快捷键却让第二项接收输入。只剩一个可选目标时，两种命令和快捷键都无法切入。可改用数字键、标签或「全部会话」。
- 现行规格要求命令按状态可用、展示快捷键、界面按键与 PTY 隔离。本轮补充无选中项时的起点与唯一目标可用性。期望快捷键和命令面板各按同一顺序选中同一个 ID，选中已显示项只移动焦点，选中隐藏会话填入空窗格。需覆盖 0、1、多项与已有活动项。实际使用频率未知。
- [select-session-from-empty-pane 设计](../../openspec/changes/archive/2026-12-28-select-session-from-empty-pane/design.md)按可见标签顺序选首尾。额外维护最近使用顺序会引入隐含状态。若出现目标误投，撤回本次切换变更。按[任务](../../openspec/changes/archive/2026-12-28-select-session-from-empty-pane/tasks.md)验证两个入口、首键和[快捷键参考](../reference/shortcuts.md)。
- `f48b4cf` 实现，`bc505ab` 同步窗格接焦时的选中项，真实终端与浏览器快速往返通过。[交付与用例](FEATURES.md)

## REQ-008 · 识别命令面板的当前选择和不可用原因

**可访问性 · 第 9 轮已交付** · [第 8 轮实测](P5-8.md) · [主题约定](../../openspec/specs/theme-customization/spec.md) · [命令可用性](../../openspec/specs/command-palette/spec.md)

- 用户通过方向键选择「上一个会话」时需要辨认 Enter 的执行目标，只有一项时还需看清禁用原因。目前可通过输入完整名称缩小范围。用 Chromium 151 在内置浅深色下读取计算样式并合成透明背景。选中行只改变底色，与列表背景的对比度分别为 1.21、1.52。底部说明为 4.63、3.94。现有焦点与正常文字阈值为 3、4.5。
- 禁用行整体透明度 0.55，选中时原因分别为 2.35、2.40。禁用状态需要和可执行项有区别，说明文字仍需可读。核对同类产品如何标出键盘目标与不可用原因，哪些属于既有约定，哪些需新增体验。下轮分别验证浅深色、窄窗、滚动首尾、禁用可浏览且不可执行、鼠标与键盘切换。读屏与真实使用频率待补证。
- [第 9 轮调研](RESEARCH/round-9.md)和[本地复现](ROUNDS/round-9.md)。单个 Session 下过滤「切换」，「上一个会话」已选中、禁用且原因可读入无障碍树，视觉上提示「Enter 执行」。无结果也提示执行，两者按 Enter 后均留在面板。用户要在按键前看清当前选择、原因和执行条件。可输入完整名称、清除条件或关闭面板改用标签，仍难以解释为什么 Enter 没有反应。
- 复用 [command-palette](../../openspec/specs/command-palette/spec.md) 的单选与禁用逻辑。新增状态提示、禁用原因读数和窄窗滚动的选择识别规则交 P3。内置主题既有焦点与提示阈值、自定义反色后搜索和标题几乎消失的偏差交 P5。参考[语义配色设计](../../openspec/changes/archive/2026-09-01-refine-light-theme-execution-ui/design.md)。保留原始颜色、控制范围、输入焦点和既有快捷键。
- 选择 `clarify-command-palette-selection`。只修改底色仍会在禁用项或零结果时提示执行。用可见的选择标记和当前可用性避免这一歧义。若 Enter 目标与提示错位，撤回面板改动并回归原命令。详见[设计](../../openspec/changes/archive/2026-12-28-clarify-command-palette-selection/design.md)、[场景](../../openspec/changes/archive/2026-12-28-clarify-command-palette-selection/specs/command-palette/spec.md)与[验收](../../openspec/changes/archive/2026-12-28-clarify-command-palette-selection/tasks.md)。
- `9070aa7`、`d5aa3e5` 和 `5b74f6a` 已通过[整轮验收](ROUNDS/round-9.md)。

## REQ-009 · 取消命令面板后继续原来的操作

**键盘操作 · 第 10 轮已交付** · [本轮调研](RESEARCH/round-10.md) · [30 组对照](ROUNDS/round-10.md) · [第 9 轮复现](P5-9.md) · [命令面板](../../openspec/specs/command-palette/spec.md) · [设置工作区](../../openspec/specs/settings-workspace/spec.md)

- 键盘用户在「设置 → 外观」聚焦分类后，打开命令面板查找快捷键，再按 Esc、Ctrl+Shift+P 或点击遮罩取消。第 9 轮 Windows Chromium 实测，焦点落在页面根节点，Tab 回到「返回工作区」，需要从头导航或用鼠标重新定位。0、1、3 个 Session 均复现。终端零写入。
- 用户希望取消后继续在原设置控件操作。[原设计](../../openspec/changes/archive/2026-12-13-add-command-palette/design.md)与现行规格要求工作区归还活动终端。设置下工作区隐藏，需核对同类产品、设置输入框、原控件失效时的可见目标，以及取消和真正执行命令之间的差异。沿用现有 Session、Sharing 和模态层边界。
- 另一路径见[第 9 轮 P6](ROUNDS/round-9.md)。在活动终端或终端查找框打开命令面板，按 Esc 或快捷键后键入 a，活动终端收到一次。左键点遮罩取消后焦点落到 body，a 丢失。只在遮罩按下时阻止默认行为即可恢复，设置页仍需明确原控件和回退目标。现有命令面板规格只明确了 Esc 的归焦。下一轮一起评审取消后如何继续之前的操作。
- 取消与执行分别验收。取消后设置原控件可操作，输入框选区可继续编辑。控件失效时应有同页目标。工作区有活动 Session 时首键只送活动终端一次，空窗格与零会话保留可见操作目标且零写入。执行「返回工作区」「新建会话」或「搜索终端」仍由命令决定接焦。审批卡片优先。
- 当前快捷键参考把 Esc 目标写成终端，设置页工作区隐藏，现行命令面板仅明确工作区 Esc 归焦。遮罩和设置下的目标需要新增约定。文件传输与应用更新均未定义该行为。原有设置编辑、Session 选择、Sharing 与权限由各自契约约束。
- 第 10 轮入选。[提案](../../openspec/changes/archive/2026-12-29-restore-focus-after-palette-cancel/proposal.md) · [设计与回退](../../openspec/changes/archive/2026-12-29-restore-focus-after-palette-cancel/design.md) · [验收场景](../../openspec/changes/archive/2026-12-29-restore-focus-after-palette-cancel/specs/command-palette/spec.md) · [任务](../../openspec/changes/archive/2026-12-29-restore-focus-after-palette-cancel/tasks.md)。保留工作区 Esc 回终端，设置与零会话恢复原控件，缺失时回到当前分类或快速新建按钮。
- 实现 `114f96a`，Windows 快速关闭修复 `1487a22`。[验证结果](FEATURES.md)

## REQ-010 · 辨认已运行后异常退出的 Session

**状态与恢复 · 第 11 轮已验收并归档** · [真实 Windows 复现](P5-10.md) · [Session 生命周期](../../openspec/specs/terminal-sessions/spec.md) · [全部会话](../../openspec/specs/desktop-terminal/spec.md)

- 用户在多个同名终端中排查已经运行的 Shell 为何结束。PowerShell 显示提示符，执行 `exit 7` 后界面却提示「终端启动失败」。用户只能翻看仍可见的内容判断它有无运行过。状态文案还用于标签与全部会话的搜索。
- 期望用户依据当前可见事实辨认终态，选对要查看或重新启动的 Session。核对正常退出、非零退出、真正创建失败、重开窗口、查询兼容和 Sharing 边界。需区分现有说明偏差与新增体验，实际频率及用户需要哪些退出细节尚待查证。
- [第 11 轮调研](RESEARCH/round-11.md)与[两次真实对照](ROUNDS/round-11.md)。同名 Shell 分别以 7 和 23 退出，当前窗口与重新唤起后均搜不到任一退出码。ID 后缀能区分条目，用户仍需知道哪个 ID 对应退出码。期望标签、列表、终态提示和筛选一致，原值 `failed` 可查。用户按 `Enter` 后才选中，再显式重新启动。只认本地 PTY 结果。
- 轮初[桌面规格](../../openspec/specs/desktop-terminal/spec.md)的退出场景仅列 `exited/interrupted`，查看场景和[终态替换约定](../../openspec/specs/terminal-sessions/spec.md)包含失败项。真正的创建失败在请求时拒绝。本轮明确 `failed` 终态与本地数值，验证旧查询、重复启动请求和故障排查说明。目录和历史恢复缺少项目证据。
- 第 11 轮 `show-session-exit-code` 已验收，在受限本地摘要中提供首次确认的非零退出码，保留旧状态查询。实现 `3b3b6f5`，重命名失败归焦修复 `ad18a01`。[提案](../../openspec/changes/archive/2026-12-30-show-session-exit-code/proposal.md) · [设计与回退](../../openspec/changes/archive/2026-12-30-show-session-exit-code/design.md) · [验收场景](../../openspec/changes/archive/2026-12-30-show-session-exit-code/specs/desktop-terminal/spec.md) · [任务](../../openspec/changes/archive/2026-12-30-show-session-exit-code/tasks.md) · [验证结果](FEATURES.md)。
