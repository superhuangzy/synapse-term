# 第 12 轮调研 · 持续查看并处理多 Session 工作区

核验日期为 2026-12-30。项目基线为 `feat/iteration-round-12` 的 `720b2c4`，包含前 11 轮交付。本报告只记录 P1 研究，候选方案尚需 P3 定案。没有新增访谈、人工反馈或侧栏批准记录。

## 建议与证据强度

建议将本轮交付单位设为一项完整能力。用户在 20 个 Session 中持续看到哪些隐藏会话有新输出，按新输出、Sharing、运行中或终态缩小范围，核对名称和 ID 后切换目标，并复用已有单个 Session 操作。可选会话总览与顶部标签、「全部会话」共存，默认关闭。宽窗口可放在侧边，窄窗口应使用终端上方的有限高度区域并允许关闭，具体尺寸由 P3 和界面验收确定。

项目证据足以支持“现有导航缺少持续查看与元数据筛选的组合流程”。它尚不能证明侧栏的采用率、节省时间或用户偏好。推荐依据为本轮可复现障碍与既有 REQ-003 的延伸，同类产品提供设计线索。

**最强反对理由来自本项目自身。** 2026-10-18 的导航决议明确选择顶部标签与「全部会话」，理由包括保留终端宽度。总览若默认出现、替代标签或在窄窗持续挤占一列，会背离已记录的选择。该原帖并未批准本轮候选。保留默认布局和原入口、让用户显式打开并随时关闭，是本轮建议成立的条件。[历史导航决议](https://github.com/superhuangzy/synapse-term/issues/17#issuecomment-6245172337)

## 用户、场景与任务

用户同时保留约 20 个本地 PTY Session，部分持续输出，部分已经结束，部分已 Sharing。用户在当前终端继续输入的同时，希望持续掌握其他 Session 的变化，找到下一项要查看或处理的对象，确认身份后操作，并继续观察剩余项。

“运行中”只表示 PTY 处于 `running`。“终态”对应 `exited`、`interrupted` 和 `failed`，不能解释为远端命令成功或失败。新输出提示沿用隐藏会话语义，表示本次隐藏期间收到实时输出。它不承担完成通知、审批提醒或未读消息计数。[领域语言](../../../CONTEXT.md) · [桌面规格](../../../openspec/specs/desktop-terminal/spec.md)

## 历史项目证据

| 编号 | 日期与适用范围 | 类别 | 已有证据与本轮意义 |
| --- | --- | --- | --- |
| H1 | 2026-10-18，导航原型决议 | 历史决议记录 | Issue #17 记录当时选择 A。日常 1–6 项直接点标签，20 项用滚动或检索，同时保留完整终端宽度。不能据此声称已选择常驻侧栏。[原帖](https://github.com/superhuangzy/synapse-term/issues/17#issuecomment-6245172337) |
| H2 | 2026-12-28，第 5 轮及 REQ-003 | 已记录的项目复现 | 420×640、20 项中，末项的新输出位于初始可视区外。第 5 轮已交付固定入口汇总，解决了是否有隐藏会话输出的发现问题。它没有承诺持续展示对象清单或按提示筛选。[需求池](../BACKLOG.md#req-003--在固定入口发现屏幕外隐藏会话的新输出) · [研究](round-5.md) · [实现后的入口](../FEATURES.md#req-003--在固定入口发现隐藏会话的新输出) |
| H3 | 2026-12-30，第 11 轮及当前主规格 | 已交付事实 | 终态文字和可信的非零退出码已经可查。不能把本轮差距描述为“无法查找退出项”或“所有状态都不可筛”。[第 11 轮研究](round-11.md) · [生效规格](../../../openspec/specs/desktop-terminal/spec.md) |

H1 的原帖在本轮重新通过公开 GitHub API 读取。H2、H3 来自既有仓库记录，未将其重新记作本轮新增实测或新反馈。

## 本轮新增项目证据

### L1 · 实际 Renderer 的浏览器复现

主会话于 2026-12-30 使用 Node 24、Chromium 156，在 1280×720 的项目 Renderer 中通过 Vite 开发服务和 Mock API 运行 `.tmp-iteration/r12-observe.mjs`。研究员读取了脚本与 `.tmp-iteration/r12-observe.log`，未重复声称执行真实 PTY、正式发布构建或真人测试。临时截图为 `.tmp-iteration/r12-before-overview.png`。这些忽略目录产物供本次复核，稳定结论保存在本节。

1. 打开 `/?sessions=20`，当前终端获得焦点。
2. 为隐藏的 `session-19` 和 `session-20` 注入普通输出。固定「全部会话」入口说明 2 个会话有新输出。
3. 打开「全部会话」，确认存在 20 项，输入「有新输出」。结果为 0 项。
4. 清空条件后明确选择第 20 项。工作区正确切换，该列表随选择关闭，剩余列表数为 0，页面异常数组为空。

这是新输出筛选和持续查看的可复现障碍。固定入口已有汇总，但用户仍须打开、浏览和选择，然后再次展开才能继续核对其他对象。现有行为符合快速切换规格，新增持续视图应作为功能评审。[当前浏览器用例](../../../apps/desktop/e2e/session-quick-switch.spec.ts) · [选择后关闭的实现](../../../apps/desktop/src/renderer/workspace/workspace-overlays.tsx)

### L2 · 当前搜索函数的独立执行

研究员在同日直接提取当前 `filterSessions`、`searchKey`、`getSessionAvailability` 和 `sessionPtyStatusZh`，用 TypeScript 在内存转译后执行。使用 Node 22.14.0 只验证纯筛选逻辑，未启动应用，也未把该版本当作项目支持的运行时。合成输入含 20 项，其中 17 项 `running`，另有 `exited`、`interrupted`、带退出码 7 的 `failed` 各一项。给定两项新输出和两项 Sharing 元数据，名称、类型和 ID 不包含这些查询词。

| 查询 | 实际匹配数量 | 解释 |
| --- | --- | --- |
| 空查询 | 20 | 保留全部原顺序 |
| 有新输出 | 0 | 提示元数据不在搜索字段中 |
| 已共享 | 0 | Sharing 元数据不在搜索字段中 |
| Sharing | 0 | 同上 |
| 已退出 | 2 | 同时找到 `exited` 和带退出码的 `failed` |
| 运行中 | 17 | 现有状态文字检索有效 |
| 退出码 7 | 1 | 第 11 轮能力有效 |
| 0017 | 1 | ID 片段检索有效 |

当前函数只接收 Session 摘要和文本查询。Sharing 与新输出虽然用于行内显示，却不参与匹配。因此名称偶然包含「已共享」时的文本命中不能证明元数据筛选已存在。[搜索与行呈现](../../../apps/desktop/src/renderer/sessions/all-sessions-popover.tsx) · [状态文案](../../../apps/desktop/src/renderer/session-status.ts)

### L3 · 持续查看受现有交互结构限制

「全部会话」是带搜索焦点与背景遮罩的瞬时视图，选择目标后关闭。重新打开会清空查询。列表最高 440px，20 项需要滚动。将它保持展开会占用终端上的空间和当前交互焦点，用户无法沿现有路径一边输入、一边保留完整对象清单。[浮层与遮罩](../../../apps/desktop/src/renderer/workspace/workspace-overlays.tsx) · [打开与选择逻辑](../../../apps/desktop/src/renderer/workspace/use-session-workspace.ts) · [样式](../../../apps/desktop/src/renderer/styles.css)

L1 验证了真实浏览器中的关键路径。L2 验证了元数据匹配缺失的原因。L3 为源码事实与交互推断，不包含“每次需要几秒”或使用频率结论。主会话另报告轮前 `pnpm verify` 退出 0，837 项通过、6 项既有平台跳过，构建退出 0。它们属于工程基线，不替代本功能的验收。

## 同一任务的产品对照

三款产品均能承载多个终端，并提供持续标签或按需选择器。VS Code 的终端组、WezTerm 的 tab/pane、kitty 的 tab/window 与本项目 Session 并非一一对应，本表只比较发现对象、切换和状态呈现。未在本机安装运行这些竞品。

| 产品与适用版本 | 入口、查找和操作路径 | 约束、权限与恢复 | 对本项目的启示 |
| --- | --- | --- | --- |
| VS Code 1.151.1，2026-12-19 发布 | 终端视图侧边保留列表，每项展示名称、图标及状态装饰，可直接切换并通过行操作或菜单处理。关闭侧边列表后使用下拉入口。[官方文档快照](https://github.com/microsoft/vscode-docs/blob/fcf3d42f7eb8a9d5ff935256a3881dd97f456194/docs/terminal/basics.md#managing-terminals) · [固定版本配置](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/common/terminalConfiguration.ts#L63-L116) | 该版本可设置隐藏条件和左右位置。选择到终端后由其接收焦点，本地列表操作未见新增授权步骤。工作区 Restricted Mode 对新建终端另有限制，不能映射为本项目 Sharing。[激活路径](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/browser/terminalTabsList.ts#L173-L217) | 持续列表与按需入口可服务不同空间需求。状态图标的含义不能直接当作普通新输出。 |
| WezTerm 20240203-110809-5046fc22，2024-02-03 发布 | `ShowTabNavigator` 按需列出 tab 并激活目标。配置回调可读取 `has_unseen_output` 并在标签上着色，该字段基于上次获得焦点后的输出。[固定版本选择器文档](https://github.com/wezterm/wezterm/blob/20240203-110809-5046fc22/docs/config/lua/keyassignment/ShowTabNavigator.md) · [字段与示例](https://github.com/wezterm/wezterm/blob/20240203-110809-5046fc22/docs/config/lua/PaneInformation.md) | 本地 Lua 配置提供展示逻辑，配置成本由用户承担。所读文档未提供本轮所需的 Sharing 语义。当前主分支文档新增初选行为并标为 nightly，本报告未把它归给稳定版。 | 可见标记与可找到正确目标是两个问题。沿用本项目“显示即清除”的规则，不复制竞品“获焦即清除”。 |
| kitty 0.51.1，2026-11-23 发布 | `tab_bar_edge` 支持四边，活动符号默认关闭。`select_tab` 按名称或标题与窗格组数量列出目标。`tab_bar_filter` 可过滤标签。[固定版本配置](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/options/definition.py#L2238-L2430) · [选择器](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/boss.py#L4084-L4103) | 过滤仍保留当前 tab，并同步限制部分导航动作。活动标记来自未获焦 window，标签汇总各 window。源码中该本地切换路径未见额外授权步骤。[活动汇总](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/tabs.py#L613-L650) | 过滤会影响当前项和键盘导航，必须明确范围。本项目应只过滤总览结果，保留原标签顺序、原快捷键和原批量关闭边界。 |

以上是官方文档与固定版本源码事实，检索日期均为 2026-12-30。VS Code 文档文件日期为 2026-12-15，最后提交为 2026-12-14。版本日期分别通过 [VS Code Release](https://github.com/microsoft/vscode/releases/tag/1.151.1)、[WezTerm Release](https://github.com/wezterm/wezterm/releases/tag/20240203-110809-5046fc22)、[kitty Release](https://github.com/kovidgoyal/kitty/releases/tag/v0.51.1) 核实。对照未证明竞品已有与本轮候选完全相同的筛选组合。

## 本轮重新核验的一手反馈

| 来源、日期与版本 | 第一人称障碍、临时做法与分歧 | 证据用途 |
| --- | --- | --- |
| VS Code #252647，Maxim-Mazurok，2025-06-27；正文未给出版本。后续第一人称评论截至 2026-03，1.151.1 源码仍只列左右位置 | 作者表示侧边列表占用宽度。另一位使用命令、watch 和 CLI 终端的用户表示隐藏列表会忘记有哪些终端。维护者建议缩窄列表或关闭列表回到下拉。[原帖](https://github.com/microsoft/vscode/issues/252647) · [使用者评论](https://github.com/microsoft/vscode/issues/252647#issuecomment-3859168613) · [维护者的临时做法](https://github.com/microsoft/vscode/issues/252647#issuecomment-3140472850) | 同一任务中确实存在持续可见与空间占用的张力。它支持可关闭入口，不能代替本项目偏好数据，也不能据 Issue 仍开放判断全部实现状态。 |
| WezTerm #4111，hustcer，2023-08-07；未给出明确版本 | 作者难以凭选择器内容辨认 tab，希望展示 ID 和目录。次日说明由 zsh 再启动 nu 所致，改用 nu 作为默认 Shell 后已足够使用，并请关闭。[原帖](https://github.com/wezterm/wezterm/issues/4111) · [作者自述恢复](https://github.com/wezterm/wezterm/issues/4111#issuecomment-1668825535) | 说明列表数量和身份线索应一起考虑。它已自行收敛，不能作为当前 WezTerm 缺陷，也不构成本项目新增目录或解析 Shell 的依据。 |
| kitty #9776，carminecolucci，2026-03-30；kitty 0.46.2、Linux/Hyprland | 作者报告单窗启动后输入也显示活动符号，通过切到其他窗口再切回来清除。另一使用者复现，维护者在自己的配置中未复现，并要求可靠步骤。[原帖](https://github.com/kovidgoyal/kitty/issues/9776) · [复现分歧](https://github.com/kovidgoyal/kitty/issues/9776#issuecomment-4183826093) · [维护者回复](https://github.com/kovidgoyal/kitty/issues/9776#issuecomment-4184010647) | 提示必须回归活动标记的置位、清除和焦点边界。工单关闭不证明已修复，不能外推到本轮核验的 0.51.1。 |

这些均为公开原帖中的历史反馈，本轮通过公开 API 重新读取。没有把维护者看法或研究员推断写成用户意见。第 5 轮已有 tmux #5599 和 kitty #5881，仍保留在原报告，本轮未把重复引用计为新增用户来源。

## 可以作为一项完整 feat 验收的范围

以下为 P3 的建议边界，未作为已批准规格。

| 完整流程 | 可验收结果 |
| --- | --- |
| 进入与退出总览 | 默认仍是原顶部导航。用户显式打开总览后可以持续查看，切换目标后总览保留。关闭总览不关闭、重启或移动 Session，原「全部会话」继续可用。 |
| 辨认与筛选 | 按创建顺序呈现名称、终端类型、PTY 状态、可区分 ID、新输出与 Sharing。提供全部、新输出、已共享、运行中及已结束的明确条件，并与原有文字或 ID 查询共同生效。清空后恢复原顺序。 |
| 连续处理新输出 | A 持续输入，隐藏的 B、C 收到输出。总览能缩小到 B、C。明确显示 B 后仅清除 B 的提示，C 仍可发现。筛选、浏览、打开菜单及取消不清除提示。可见未获焦窗格的普通输出不误报。 |
| 明确切换目标 | 同名项按 ID 操作。选择已显示项只聚焦其窗格，选择隐藏项换绑焦点窗格。按方向键浏览和输入法合成期间不切换、不写 PTY。目标消失或因状态不再匹配时不得误选替代项。 |
| 复用已有操作 | 通过分离的行操作入口使用现有重命名、Sharing、并排显示及关闭流程。菜单打开不先切换 Session。终态仍先查看，再通过现有入口显式重新启动或关闭。确认、pending、失败重试和部分失败使用既有机制。 |
| 动态变化后继续观察 | 状态变化、撤销 Sharing、重命名、关闭或重新启动后及时更新筛选和数量。界面清楚解释无匹配结果，允许清除条件。打开菜单的目标按完整 ID 固定，异步结果不转指其他项。 |
| 空态、窄窗与可访问性 | 覆盖 0、1、20 项，重名、长名、空结果、浅深色、自定义主题和键盘路径。窄窗不挤坏终端最小宽度，总览有可滚动且有限的高度。焦点、当前 Session 与键盘候选可辨，关闭后可继续输入且首键仅写目标一次。 |

该范围具有完整入口、实时反馈、定位、确认目标、执行已有操作及继续观察的链路。只加侧栏空壳、只加筛选按钮或只加另一处圆点，均无法单独完成上述任务。

### 必须保持的边界

- 不修改 Session 身份、生命周期、最多一个窗格绑定同一 Session 的规则，也不新增 PTY 状态或命令完成推断。[分屏规格](../../../openspec/specs/split-pane-layout/spec.md)
- 只消费当前已有受限摘要、Sharing 集合和新输出集合。总览开关、查询、筛选及布局保留在 Renderer 运行期内存，本轮无需增加 Session 或 UI 状态持久化。[ADR-0001](../../adr/0001-local-core-owns-terminal-sessions.md) · [ADR-0004](../../adr/0004-detach-ui-without-terminating-sessions.md)
- 不增加 Main 或 preload 能力，不引入主机、凭据、输出历史落盘或拓扑恢复。[ADR-0002](../../adr/0002-terminal-sessions-are-transport-agnostic.md) · [ADR-0013](../../adr/0013-single-user-local-product-boundary.md)
- Sharing 仍须显式建立，取消与退出仍沿用现有清理。打开或筛选总览不建立 Sharing、不复制 Share Text，也不让外部客户端枚举未共享项。审批模式、输出脱敏和 Sharing 输出边界不变。[ADR-0014](../../adr/0014-reintroduce-embedded-mcp-server.md) · [ADR-0015](../../adr/0015-mcp-hybrid-approval-model.md) · [ADR-0017](../../adr/0017-mcp-share-boundary-output-history.md)
- 不加入多选、批量 Sharing、关闭筛选结果、自动排序、持久分组、目录或进程探测。这些需要各自证据与 P3。本轮总览筛选不能改变现有“关闭全部”的全集含义。

现行规格只承诺顶部标签和瞬时列表，代码未违反该约定。P3 应显式为可选总览补充桌面要求，同时检查 Header、快捷键、分屏最小尺寸、工作区指南与测试矩阵。这个可逆 UI 选择本身尚未显示需要新增 ADR 的理由。

## feat 与 fix 的节奏建议

本轮优先完成上述用户流程，再用同轮 P5 处理本功能引入或有独立证据的核心缺陷。P5 的焦点、竞态、误投输入、错误和布局回归必须修复，修复数量不构成新增能力数量。

总控已规划第 12 轮会话总览、第 13 轮集中选择管理、第 14 轮稳定性。这份研究只支持第 12 轮选题。第 13 轮仍需先核实真实批量任务和已有固定关闭集合语义，再过当轮 P3。第 14 轮可围绕明确失败证据组织修复，Windows 退出后控制台宿主残留仍按 TD-005 的安全恢复条件处理，不能为了凑修复轮绕过依赖风险。[技术债](../TECH_DEBT.md)

## 文件传输草案为何不能当作几项小补丁交付

2026-12-30 核对 `add-terminal-file-transfer-and-status`，实际为 49 项未勾选、0 项完成，`validation.md` 尚不存在。没有据此断言协议不可实现或需求价值较低。[提案](../../../openspec/changes/add-terminal-file-transfer-and-status/proposal.md) · [设计](../../../openspec/changes/add-terminal-file-transfer-and-status/design.md) · [任务](../../../openspec/changes/add-terminal-file-transfer-and-status/tasks.md)

该草案自己的前 8 项任务要求固定协议、三平台普通用户离线明文部署、多跳和取消、迟到载荷隔离、路径与链接竞态、无覆盖发布及资源预算验证。之后还涉及 SessionActor 有序协调、MCP 上下文失效、Main 文件授权、协议输出隔离、目录与文件系统差异、快照和全生命周期。它跨越现有权限与输出边界。

可以独立推进前置验证并留下结论，但这只完成技术可行性工作。未经验证便交付若干按钮、任意上传脚本或部分协议解析，不满足已写明的真实文件往返、失败恢复及三平台契约。若要缩小产品范围，须先修订同一变更并重新通过 P3，不能将前置验证任务悄悄删成普通 UI 补丁。当前总览则能复用已有数据与操作，不依赖该草案。

## 来源获取与限制

按要求实际调用了 web 工具。`search_query` 返回未配置可用搜索 provider/API，`open` 返回当前模型无法打开网页。随后通过官方 HTTPS 文档和 GitHub 公开 API 完成核验，没有将失败写成浏览成功。

`gh issue view` 因本机未登录无法读取。公开只读 API 使用以下命令恢复，`public-read` 为非凭据字面量，`Authorization` 头声明匿名读取，命令不包含真实 Token。对 WezTerm #4111 使用 `-i` 重新核对，响应为 `HTTP/2.0 200 OK`。本轮涉及的 Issue、评论及 release 均使用同一公开读取方式。

```sh
GH_TOKEN=public-read gh api -i -H 'Authorization: none' \
  repos/wezterm/wezterm/issues/4111 \
  --jq '{number,html_url}'

GH_TOKEN=public-read gh api -H 'Authorization: none' \
  repos/superhuangzy/synapse-term/issues/17/comments \
  --jq '.[] | {created_at,html_url,body}'
```

官方文档及固定版本源码由 `curl --location --fail --silent --show-error` 读取公开原文。VS Code 官方文档地址头部响应为 HTTP 200。一次尝试的 WezTerm `overlay/tab_navigator.rs` 路径返回 404，未以该路径支持任何结论，改用固定版本官方文档。

## 资料缺口与推翻条件

- 没有本项目会话数量分布、反复打开列表次数、筛选使用频率、人工任务耗时或采用率。20 项为已有上限与可复现压力场景，不能说多数用户长期保留 20 项。
- 历史导航选择不等于本轮对可选总览的偏好。若可选打开后仍明显遮挡或压缩用户所需终端面积，应调整响应式布局或撤回总览入口，保留已有快速切换。
- 本轮浏览器证据来自生产 Mock Renderer，未涵盖真实 PTY、多平台系统焦点、读屏硬件和 macOS 原生窗口。应在实现后按适用环境验证，不能以源码对照替代。
- 新输出筛选下，显示目标会使其离开筛选结果。P3 必须明确当前 Session 与键盘候选的区分、空结果说明和失效目标行为，避免下一次 Enter 落到另一项。
- 尚无扩大到目录、当前命令、完成检测或持久化分组的本项目证据。竞品示例不能补足这些缺口。

P1 建议进入 P2/P3。验收依据应锁定“持续观察到目标处理后继续观察”的完整流程，并将实际空间、误选和输入路由结果作为判断标准。
