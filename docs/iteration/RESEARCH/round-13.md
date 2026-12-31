# 第 13 轮调研 · 按明确目标集合清理 Session

核验日期为 2026-12-30。本轮以第 12 轮已交付的会话总览及当前工作树为项目证据，应用包版本为 0.9.1，总览实现记录为 `30ed551`、`27fafc1`。研究员没有执行 Git 操作、修改产品代码或测试，也没有新增访谈或竞品实机观察。总控的本轮浏览器证据已单独读取复核，见下文。REQ-012 仍为候选，以下建议须经 P3。

## 结论与反对依据

建议 P3 评估一个完整且有限的流程。用户在 20 个混合运行中、已结束与 Sharing 的 Session 中，显式选择若干分散目标，核对固定 ID 集合后关闭，保留其余项，并能辨认失败项后再次确认重试。最小候选只增加总览中的选择与「关闭已选择」流程，复用现有关闭能力。自动清理、批量 Sharing、关闭筛选结果和选择全部均缺少本轮必需性证据。

**支持强度有限。** 源码与规格能说明任意分散集合目前需要逐项处理，同类产品证明集合操作有成熟先例。它们没有证明本项目的使用频率、错误率、节省时间或用户偏好。本轮没有新增真人需求，不把路线图、维护者任务或历史导航原型当作 REQ-012 的批准记录。[候选状态](../BACKLOG.md#req-012--按明确选择集中管理-session) · [路线图](../ROADMAP.md)

最强反对依据有三项。总览现在已有单项菜单，用户完全可以逐项关闭少量目标。全部及左右范围也已支持一次处理相应集合。多选会新增当前 Session、键盘候选、批量选择三种不同状态，并增加筛选后隐藏选择和误关运行中 Session 的风险。因此，P3 若无法在同一 20 项任务中验证清楚的选择与恢复收益，可以暂缓多选并保留现有步骤。历史导航决议还优先保留终端宽度，新的选择栏必须继续遵守可关闭总览与窄窗有限高度的边界。[现有总览](../../../openspec/specs/desktop-terminal/spec.md#requirement-optional-session-overview) · [历史导航决议，2026-10-18](https://github.com/superhuangzy/synapse-term/issues/17#issuecomment-6245172337)

## 同一任务与已有替代步骤

本轮总控建立的任务为 20 项中清理第 2、5、8 项，前十项均已结束，明确保留已结束项 3、当前运行项 11 及 Sharing 项 15。目标身份以完整 ID 固定，序号只描述样例位置。用户需要保留其余 17 项，不能以是否已结束推断是否可丢弃。运行项、Sharing 项作为被选目标及同名目标的场景仍待后续验证，不能据这一次样例声称已经覆盖。[Session 语义](../../../CONTEXT.md) · [Sharing 与退出](../../../openspec/specs/terminal-sessions/spec.md)

| 现有路径 | 如何完成相同任务 | 能力与限制 |
| --- | --- | --- |
| 总览逐项关闭 | 打开总览，以 ID 或状态定位第 2 项，打开该行菜单，选择关闭并确认。对第 5、8 项重复，失败项保留后再次处理 | 这是当前可完成的替代流程。菜单不必先切换活动终端，未选项可保留。三个分散目标需要三次独立确认，用户自行记住剩余集合。研究未测量耗时。[总览与菜单实现](../../../apps/desktop/src/renderer/sessions/session-overview.tsx) · [现行目标约束](../../../openspec/specs/desktop-terminal/spec.md#requirement-session-overview-targeted-interaction) |
| 单个标签或全部会话关闭 | 用已有搜索核对 ID，逐项关闭 | 同样可完成任务，没有共同待处理清单。不能描述成当前完全无法清理指定项。[工作区指南](../../guides/terminal-workspace.md) |
| 全部或左右范围关闭 | 仅当待清理项恰好等于整个范围时使用，左右范围排除锚点 | 样例第 2、5、8 项不构成现有范围。将其他 17 项纳入会违反任务。筛选总览不会缩小既有全部或左右范围。[范围与部分失败规格](../../../openspec/specs/desktop-terminal/spec.md) |

## 项目证据与待复核行为

以下条目均在 2026-12-30 读取。源码结论适用于本轮工作树，文档中的提交号仅用于追溯已交付总览，未额外读取或推断 Git 状态。

| 编号与类别 | 已核实事实 | 对本轮的意义 |
| --- | --- | --- |
| P1 · 当前源码 | 总览维护查询、条件和单个高亮 ID，行按钮切换 Session，独立行菜单传完整 ID。没有待关闭 ID 集合或多选接口。[源码](../../../apps/desktop/src/renderer/sessions/session-overview.tsx) | 任意集合选择属于新增体验。现有高亮或活动状态不能直接冒充批量选中。 |
| P2 · 已有规格及实现 | 既有全部、左右范围关闭逐项结算。`settleSessionClosures` 使用 `Promise.allSettled`，fulfilled 包含 Main 已不再持有目标的 false 结果，reject 记失败。成功项移除，失败项保留并提示。[结算实现](../../../apps/desktop/src/renderer/sessions/session-close.ts) · [生效规格](../../../openspec/specs/desktop-terminal/spec.md#requirement-partial-batch-close-recovery) | 部分失败处理已有基础，不能算作全新能力。新流程需保留失败集合并给出明确重试路径，不能因一项失败重放全部原目标。 |
| P3 · 已有交互契约 | 关闭前确认，取消零关闭，初焦取消，Tab 留在确认框，pending 禁止重复与反向提交，结算后按实际结果更新。[交互反馈](../../../openspec/specs/interaction-feedback/spec.md) | 新集合流程必须沿用，不能将 Escape 写成撤销已经接受的关闭。 |
| P4 · 项目历史决议 | Issue #17 的 `superhuangzy`，OWNER，于 2026-10-18 03:25:56 UTC 记录用户采纳 A 导航及配套回退规则。记录涵盖打开确认时固定列明的 ID 集合、名称与可区分 ID、数量与运行数量、新项不加入、部分失败剩余项再次确认。评论同时说明未直接改写主规格，需进入后续 OpenSpec。[明确采纳记录](https://github.com/superhuangzy/synapse-term/issues/17#issuecomment-6245172337) | 这是历史采纳记录，覆盖当时单个、左右、全部关闭。它没有批准本轮任意集合选择，也没有提供采用率。 |
| P5 · 源码复核线索 | 当前 `closeAllSessions` 在提交时映射当时的 `sessions`，`closeRangeSessions` 在提交时按锚点及方向切片。对应确认正文显示数量或方向，没有列出完整目标清单。[提交路径](../../../apps/desktop/src/renderer/workspace/use-session-workspace.ts) · [确认呈现](../../../apps/desktop/src/renderer/workspace/workspace-overlays.tsx) | 与 P4 历史记录存在待核对的实现差距。主规格当前明确部分失败和目标后果，不能仅因历史记录更细就直接判定新的规范违规。建议 P5 独立验证打开确认后新增项是否进入原范围，再按已批准材料裁定。此线索不扩大 REQ-012。 |

本轮已向主控报告 P4/P5 及其影响，未默默以历史原型替代当前规格。研究没有观察到领域语言或 ADR 要求新增多选，也没有发现必须增加 Main、preload 或 MCP 能力的证据。关闭仍沿用用户本机显式操作，终止的是本地 PTY Session。[ADR-0001](../../adr/0001-local-core-owns-terminal-sessions.md) · [ADR-0002](../../adr/0002-terminal-sessions-are-transport-agnostic.md) · [ADR-0013](../../adr/0013-single-user-local-product-boundary.md)

### P6 · 总控新增浏览器证据

总控于 2026-12-30 在 1280×720、真实 Chromium 的 Mock Renderer 中执行上述任务。研究员读取 `.tmp-iteration/r13-baseline-cleanup.mjs`、`.json` 与[本轮过程记录](../ROUNDS/round-13.md)，没有将其写成自己独立执行或真实 PTY 结果。原始脚本与结果在忽略目录，稳定结论保存于此。

1. 打开 20 项，其中前十项已结束。将第 15 项 Sharing，活动终端设为第 11 项。
2. 打开总览并选择已结束，结果为十项。复选框为零，按所选关闭或清理按钮为零。
3. 依次对 `session-2`、`session-5`、`session-8` 使用行菜单和关闭确认，共三次独立确认。
4. 最终标签 17 项，已结束筛选七项。保留的终态项 3 可见，活动仍为 11，Sharing 条件仅显示 15，Renderer 错误数组为空。

这证明逐项替代可用，差距为尚不能先复核一个非连续集合再统一确认。它没有测量真人耗时、操作频率、错误率、真实后端清理或辅助技术行为。

## 三个直接可比对象

三者均按“保留重要项，只处理第 2、5、8 个分散目标”比较。以下为官方文档和固定版本源码推演，没有安装运行竞品。tmux 的 session/window/pane、Windows Terminal 的 tab/pane、VS Code 的 terminal instance 与本项目 Session 的所有权不同，不能据名称相同直接照搬。

| 对象、日期与固定版本 | 同任务入口、选择与执行 | 确认、取消、动态变化与恢复证据 | 适用边界与取舍 |
| --- | --- | --- | --- |
| VS Code 1.151.1，2026-12-19 发布，2026-12-30 核验 | 终端列表开启 `multipleSelectionSupport`，以 instanceId 保持身份。其关闭选中终端命令遍历 `getSelectedViewInstances` 并调用 `safeDisposeTerminal`，因此可处理分散目标，另有独立 Kill All。[列表 L100–114](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/browser/terminalTabsList.ts#L100-L114) · [关闭 L1491–1539](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/browser/terminalActions.ts#L1491-L1539) · [发布日期](https://github.com/microsoft/vscode/releases/tag/1.151.1) | `safeDisposeTerminal` 在面板终端有子进程且 `confirmOnKill` 为 panel/always 时请求确认，否决即返回，否则等待退出。选中集合关闭采用 Promise.all。所读路径没有本轮要求的共同 ID 复核清单、逐项失败报告和失败集合重试承诺。[服务 L442–455](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/browser/terminalService.ts#L442-L455) | 多选进行时不会因一次普通列表选择就将焦点送入某终端。右键选中项也保留集合，可借鉴选择和激活分离。[焦点与菜单 L173–200](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/browser/terminalTabsList.ts#L173-L200) 本项目所有关闭仍须遵守既有确认，不据竞品条件确认而放宽。 |
| Windows Terminal v1.25.3551.0，2026-12-22 发布。动作文档固定于 2025-08-21 提交 `5b3d5eb`，2026-12-30 核验 | 官方 `closeTab` 关闭给定索引或当前 tab，`closeOtherTabs` 保留一个索引，`closeTabsAfter` 关闭其后项目。对分散三项可逐项关闭，所读动作没有直接表达该任意集合的参数。[固定文档](https://github.com/MicrosoftDocs/terminal/blob/5b3d5ebdf35b2c5a73f6e8565ad0d8fc9e74a942/TerminalDocs/customize-settings/actions.md#close-tab) · [发布日期](https://github.com/microsoft/terminal/releases/tag/v1.25.3551.0) | `_RemoveTabs` 接受 tab 向量并逐个等待关闭。只读窗格会请求确认，用户未明确确认则返回 false。源码范围仅证明这些路径，没有据此声称所有 tab 都有相同确认或失败重试。[固定源码 L689–716、816–839](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/TabManagement.cpp#L689-L839) | `closePane` 关闭活动 pane，最后 pane 会关闭 tab，最后 tab 进一步关闭 window。[固定文档](https://github.com/MicrosoftDocs/terminal/blob/5b3d5ebdf35b2c5a73f6e8565ad0d8fc9e74a942/TerminalDocs/customize-settings/actions.md#close-pane) 这说明关闭对象与布局后果需要写清。本项目关窗只分离 UI，不能复制其最终窗口行为。 |
| tmux 3.5a，2024-10-05 发布，2026-12-30 核验 | `choose-tree` 展示 session/window/pane。方向键移动当前项，t 切换 tag，T 清除，C-t 全标记，x 关闭当前项，X 关闭 tagged 集合，冒号对各 tagged 项运行命令。可标记三个分散目标再 X。[固定手册 L2634–2727](https://github.com/tmux/tmux/blob/3.5a/tmux.1#L2634-L2727) · [发布日期](https://github.com/tmux/tmux/releases/tag/3.5a) | X 无 tag 时不执行，存在 tag 时提示数量，回调只接受 y 后执行，q 退出树模式。所读实现按确认时的 tagged 数据执行，没有本轮所需的每项 ID 展示及失败重试结果界面证据。[确认与执行](https://github.com/tmux/tmux/blob/3.5a/window-tree.c#L1098-L1167) · [提示 L1281–1338](https://github.com/tmux/tmux/blob/3.5a/window-tree.c#L1281-L1338) | m/M 是 marked pane，与 t/T 的 tagged 集合不同。不要误将“标记当前 pane”写成多选。其过滤若产生空列表会被忽略，本项目已定义明确空态，沿用当前约定。[固定手册](https://github.com/tmux/tmux/blob/3.5a/tmux.1#L2634-L2727) |

这些本地 UI 路径没有本项目 Sharing 或外部客户端授权含义。选中 Session 不应建立、撤销或扩大 Sharing。成功关闭选中的 Sharing Session 后，沿用既有生命周期清理，失败和取消不先行假装关闭。其他 Sharing Session 必须继续保留。[Sharing 边界](../../../CONTEXT.md) · [ADR-0014](../../adr/0014-reintroduce-embedded-mcp-server.md) · [ADR-0017](../../adr/0017-mcp-share-boundary-output-history.md)

## 作者原帖中的反馈与分歧

以下均于 2026-12-30 通过 GitHub 第一方公开 API 重读。它们是历史原帖，正文未写版本处明确保留未知。没有把历史工单的状态当作当前版本是否修复的证据。

| 来源与日期 | 作者陈述与适用范围 | 能支持和不能支持的判断 |
| --- | --- | --- |
| VS Code #121963，joaomoreno，2021-04-22，正文未写版本 | 作者提出让终端列表支持多选以删除一个范围，理由涉及已有 list/tree 能力。[原帖](https://github.com/microsoft/vscode/issues/121963) 对应 PR #122148 于 2021-04-26 合并。[第一方 PR](https://github.com/microsoft/vscode/pull/122148) | 这是明确的历史实现提议，可以解释 VS Code 的多选由来。它没有本项目用户身份、20 项清理记录、使用频率或部分失败体验，不能据此宣称真人普遍需要任意集合关闭。 |
| Windows Terminal #2976，gdevacc12，2019-09-29，正文未写版本 | 作者担心多 tab 退出误伤后台工作，提出关闭前确认及可配置提示。[原帖](https://github.com/microsoft/terminal/issues/2976) | 支持破坏性范围在执行前可复核这一风险线索。它讨论应用退出，不能充当多选需求或本项目默认全选的依据。 |
| Windows Terminal #6549，vhanla，2020-06-17，正文未写版本 | 作者报告在 vim、neovim、far 等程序中误按关闭会丢失未保存工作，期望可阻止或确认关闭。[原帖](https://github.com/microsoft/terminal/issues/6549) | 提醒 running 不等于可安全丢弃。研究没有验证每种程序和当前版本的行为，不能承诺检测未保存内容，更不能将本地 PTY 状态推断成远端程序是否安全。 |

本轮未找到或声称存在 tmux 作者针对这项相同清理任务的新反馈。固定版本手册与源码足以证明其选择机制，不能替代使用者意见。第 12 轮其他产品清单及活动标记反馈没有复制为本轮新增来源。

## 提交 P3 的最小完整范围

以下是研究推断与建议，没有写入生效规格。可以先实现显式逐项选择，排除快捷全选、范围选择和自动按终态清理，减少首次交付的范围歧义。

| 阶段 | 建议的完整行为 | 必须验证的结果 |
| --- | --- | --- |
| 进入选择 | 用户从已打开总览显式进入选择模式。复选控件与切换 Session、行菜单分开，展示已选数量，零项时关闭动作不可执行 | 浏览、勾选、取消选择均不切换终端、不清新输出、不改变 Sharing、不向 PTY 写入。活动项、候选与勾选有不同可见状态及无障碍名称。 |
| 构建集合 | 以完整 Session ID 保存集合。过滤或查询仅改变视图，已选的隐藏项仍计数，并可在提交前全部复核和清除 | 不将新匹配项自动加入。界面要说明隐藏选择数量，禁止将“显示 3 项”暗示为“已选 3 项”。关闭总览或退出选择时清空临时选择，不执行操作。 |
| 固定确认 | 点击关闭时拷贝本次 ID 集合，显示每项当前名称、可区分且可完整读取的 ID、状态与 Sharing，展示总数、运行数量和 PTY 不可恢复后果 | 提交只使用该集合。新建项、同名项、重新排序、筛选变化均不能扩大范围。初焦取消，确认内容可滚动，操作按钮始终可达。 |
| 处理状态变化 | 已选项改名、退出、撤销 Sharing 时更新说明。原 ID 消失时标明不可用并从可执行目标排除，重新启动产生的新 ID 不继承选择 | 不按行号、名称或当前筛选结果替换目标。提交前校验存续与当前摘要。若确认中的风险事实增加，应重新让用户看到并确认变化，不能沿用旧文案直接执行。 |
| 取消和提交 | 未提交的取消与 Escape 只退出当前确认并保留 Sessions，返回可见的选择控件。提交后以既有 pending 规则隔离重复输入 | 未提交零关闭，重复 Enter/点击只提交一次，pending Escape 不撤销后端关闭。后台 PTY 零误写，覆盖层继续遵守现有审批优先级。 |
| 逐项结算 | 复用既有 close API 与逐项结算，成功项移除，失败项继续可见并有原因，清楚显示成功数与未完成数 | 未选中的 17 项及其 Sharing、窗格绑定、输出保持。关闭目标成功才清理对应 UI 状态，不把失败项伪装成成功。 |
| 手动重试 | 只保留失败 ID 集合作为待处理项。用户再次发起时按当前状态显示新的固定确认，明确确认后仅重试剩余项 | 已成功项不重放，后来新建或匹配项不加入。异常结果仍有疑问时先通过现有受限状态读取核对，不自动将异常解释成肯定未关闭。 |
| 窄窗与键盘 | 在 360×600、420×640 和 1280×720 下完成三目标选择、读取确认、取消、部分失败与重试。长中文名和完整 ID 可换行或内部滚动 | Tab/Shift+Tab、Space 切换复选、Enter 执行明确控件，输入法及长按不穿透终端。读屏可获知名称、ID、选中状态、隐藏选择数和结果，浅深色与自定义主题沿用现行对比度要求。 |

其中“风险事实增加后重新确认”需要 P3 明确具体失效规则。可能的实现选择包括阻止旧确认提交并要求重新打开，或在同一确认中显著提示后重新授权。研究没有提前批准其中一种。没有项目证据要求中止已接受的后端关闭、全应用锁定、自动重试或新增持久化。[既有确认与键盘约束](../../../openspec/specs/interaction-feedback/spec.md)

最小验收应使用固定的三目标集合，再分别注入单项失败、确认后新建、目标消失、同 ID 退出、重启新 ID、Sharing 变化和窄窗滚动。每种情况都记录实际 close 调用的完整 ID、剩余 Session 集合、Sharing 集合及 PTY 输入。主控可将其作为 P2/P3 的可复现任务，产品实测结果应写入本轮独立复现记录，不能用本报告的源码推演代替。

## 来源获取、失败与返工记录

已先调用 web 搜索及打开。搜索服务未配置 provider/API，三个官方查询全部失败。打开服务声明当前模型不能打开网页。随后使用官方 HTTPS 原文及 `GH_TOKEN=public-read gh api -H 'Authorization: none'` 匿名读取，public-read 为非凭据字面量，没有登录、创建工单、评论、改标签或发送外部消息。源码路径通过各仓库固定 tag 的 tree/contents 定位。[VS Code 固定源码目录](https://github.com/microsoft/vscode/tree/1.151.1/src/vs/workbench/contrib/terminal/browser) · [Windows Terminal 固定源码目录](https://github.com/microsoft/terminal/tree/v1.25.3551.0/src/cascadia/TerminalApp) · [tmux 固定目录](https://github.com/tmux/tmux/tree/3.5a)

本研究子任务可核实的失败及辅助返工为 **13 次**，按一次失败调用或一次需要重做的读取批次计。该数供主控加入本轮原有累计，不代表整轮总数，也不重置任何预算。

| 事件 | 次数 | 恢复与影响 |
| --- | --- | --- |
| 把上轮路径先读为根 RESEARCH/round-12.md | 1 | 文件不存在，改为 docs/iteration/RESEARCH/round-12.md，未写错文件。 |
| 合并读取输出过长 | 2 | 两次返回截断，随后分段读取 CONTEXT、ADR 与研究材料。没有根据被截断段落作结论。 |
| web 搜索服务不可用 | 1 | 一次调用含三个查询，均缺 provider/API。改第一方公开原文。 |
| web 打开服务不可用 | 1 | 一次调用含三个官方 URL，被服务拒绝。没有声称已浏览成功。 |
| 工具编排 JavaScript 字符串语法错误 | 1 | 命令未执行，改模板字符串后恢复。 |
| gh tree 的 jq 正则转义错误 | 1 | 改 contains/endswith 路径筛选，没有猜测或写入源码路径。 |
| 原文提取模式不合适 | 2 | 两批 grep 转义或首个匹配过宽，未得到目标内容。改 grep -E 与精确行段后取得原文。不是网络请求失败。 |
| VS Code 初次反馈检索过宽 | 1 | 结果无关，收窄标题得到 #121963 及第一方 PR，未引用无关结果。 |
| raw 内容用 head 提前关管道 | 1 | curl 返回 23，属于输出端提前关闭。改完整过滤，没有把该返回记作来源不存在。 |
| safeDisposeTerminal 提取括号转义错误 | 1 | grep 报错且 curl 因管道关闭返回 23，改固定字符串取得 L442–455。 |
| prettier 不在注入的工具链 PATH | 1 | 直接命令不存在，改用项目 pnpm exec 入口执行格式化。内链检查独立通过。 |

## 仍需补齐与推翻条件

- 缺少本项目用户实际清理数量、分散集合频率、逐项操作是否构成障碍和多选误操作率。20 项是既有压力场景，不代表多数用户使用习惯。
- 研究员仅作公开资料核验、当前源码检查及总控浏览器记录复核。总控的 Mock 浏览器流程没有新增真实 PTY、读屏设备、Windows/macOS 或竞品安装测试。实现后必须分别验证，Linux 结果不能替代正式平台。
- P3 需要明确选择跨筛选的表现、确认中状态变化、选择退出与焦点恢复。若隐藏选择导致用户不能可靠预测关闭对象，应调整交互或暂缓多选，保留逐项关闭。
- 固定集合的历史决议与当前全部/左右提交计算应作为独立既有行为线索核验，不能为了交付 REQ-012 顺便改变原全部或左右的业务范围。
- 没有证据需要进程探测、未保存文件判断、远端终止保证、批量 Sharing、持久分组或 Session 恢复。这些均不属于本轮最小完整范围。

建议在保留以上证据缺口的前提下进入 P2/P3，按“明确集合、固定确认、取消保留、逐项结算、失败再确认”验收完整任务。是否采用多选仍由当轮 P3 判断。
