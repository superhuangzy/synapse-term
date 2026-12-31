# 第 5 轮过程记录

2026-12-28 06:20（北京时间）起，`auto/round-5`，轮初 `a6125cf979c561430bb6dec089e21ecf0389e5e8`。参数见[状态](../STATE.md)。

## P1 调研

- 核对 `round-4-done`、集成分支、工作树、台账、提交和上轮交付。沿用上轮已验证的同代码、同环境[轮末指标](round-4.md)。
- 分派 Herschel 仅在本轮研究报告中提交一手来源、日期、对照和资料缺口。Codex 核实本地行为。主题为隐藏 Session 的新输出标记与清除时机。

06:21–06:27 · 结果 DONE。核对 [Herschel 的报告](../RESEARCH/round-5.md)、tmux 3.8a 的 alerts.c 与 session.c、kitty 0.51.1 的 screen.c 和两份用户原帖 #5599、#5881。tmux 按后台窗口标记，kitty 依据窗格焦点。本项目按[是否绑定窗格](../../../CONTEXT.md)判断隐藏，未聚焦的可见分屏不提示。缺少用户阅读末行与否的证据。

- 隔离 Electron 建立 3 个独立 Node PTY，分两批主动定时输出。活动 A，隐藏 B、C，提示数依次为标签 2、展开列表合计 4、浏览取消 2、切入 C 后 1、再输出 2。页面错误 0。先用按键触发的探针未收到输出，增加等待和换行均无效，改为终端定时主动输出后通过。探针调整共 3 次，与输入就绪有关的疑点交 P5 核实。
- Chromium 151 生产预览 420×640、20 项，1、9、20 同批各 1000 段。仅 9 和 20 提示，键盘浏览后取消仍为两项，按 ID 查看只清除 20，重载清空。终端写入 0。另仅向隐藏的第 20 项输出时，标签标记 x=3192，展开列表标记 y=1007，两者均不可见，向上环绕才可见。现有固定入口仅有总数。 Codex 验收通过。

P1 `7865840` 与 `round-5-p1` 已核对。

## P2 收集

06:28 · 结果 DONE。查 `openspec context/list/list --specs`、[隐藏项提示](../../../openspec/specs/desktop-terminal/spec.md)与[交互反馈](../../../openspec/specs/interaction-feedback/spec.md)。总数与逐项提示已有实现，固定入口缺少汇总，新增 [REQ-003](../BACKLOG.md) 一项。两项在途变更未涉及。`gh issue list --state open` 为空。分屏同时显示、浏览保留与重新显示清除均合并到原回归；查找字段扩展待补证。 Codex 验收通过。

P2 `934c713` 与 `round-5-p2` 已核对。

## P3 评审

06:28–06:31 · 结果 DONE。只选 [REQ-003](../BACKLOG.md)。反对理由是总数旁再加数字会混淆含义；改用不占宽度的提示，悬停和无障碍描述说明数量。手动横向滚动或向上环绕能找到目标，但须先猜到已有输出。直接滚到有输出的会话会干扰浏览。按提示搜索、历史名与目录检索均缺少使用证据。

- 按 grilling 和 domain-modeling 核对焦点、清除时机与已显示的分屏。现有隐藏会话与新输出提示已定义，本地汇总无需新术语、ADR 或跨会话决策。本轮 Codex 负责顶栏、测试和两份指南。回退范围见 [design](../../../openspec/changes/archive/2026-12-28-surface-hidden-session-activity/design.md)。
- OpenSpec 2.4.2 `new change surface-hidden-session-activity` 后按 instructions 逐项核对 proposal、specs、design、tasks。`status` 规划完整，4 项 done，`validate --type change --strict --no-interactive` valid=true，`instructions apply` ready，3 项待实施。命令均退出 0。保留原逐项场景并增加屏幕外提示和单独清除。 Codex 验收通过。

P3 `a08fba0` 与 `round-5-p3` 已核对。

## P4 开发

06:32–06:43 · 结果 DONE，REQ-003 已实现，待整轮验收。复核 `a08fba0` 中四份规划及 `instructions apply`。按受限 Renderer 入口和现有标记集合展示 6×6 圆点。按钮名称「全部会话」，原快捷键标题兼作无障碍描述，有提示时追加数量。改动只涉及展示层，无额外订阅、持久化或 IPC。

- [入口回归](../../../apps/desktop/e2e/session-quick-switch.spec.ts)最初把无输出描述写成空串，核对旧快捷键标题后更正。旧版收到两段后仍只有快捷键，缺少「1 个会话有新输出」，退出 1。补实现后，本文件 5 项通过，相关 Vitest 31 项通过。检查总数 20、提示数 1→2→1→0、按 ID 选择、关闭、筛选与取消。
- 生产 Chromium 在 360、420、1280 宽度浅深色实测。第 20 项输出 1000 段，焦点与输入 x 保留。关闭、悬停、展开三态对比度最低 5.78（浅）和 10.05（深），圆点和按钮中心可命中，重载清空。截图在本地 `.tmp-iteration/activity-{light,dark}-{360,420,1280,list}.png`，无控制台错误。真实 Electron 三路 Node PTY 核对描述 2→2→1→2。辅助技术核对浏览器无障碍描述，未实测读屏。
- 用户的[终端指南](../../guides/terminal-workspace.md)和维护者的[测试矩阵](../../development/testing.md)已同步。核对 CONTEXT、ADR、架构、安全及快捷键，沿用已有定义。未新增异步操作或焦点停靠点。`pnpm verify`、`pnpm build`、`pnpm test:e2e`、`git diff --check`、OpenSpec 严格检查及任务检查退出 0。810 项通过、5 项条件跳过；浏览器 70 项通过、3 项条件跳过。既有 Canvas 及大包提示。3 项 all_done，remaining=0。 Codex 验收通过。

P4 `ffa62dd` 与 `round-5-p4` 已核对。

## P5 修复

06:43–06:54 · 结果 DONE。[双轴复核](../P5-5.md)确认 1 项测试规范遗漏，2 个补强场景，0 项产品缺陷，1 个实时输出误报。两条组件回归使用内存中的 P3 原顶栏时均退出 1，当前版本转绿。Ramanujan 对两项测试增量独立复验，通过。处理器行为无改动。

- `pnpm verify` 在第一条回归后 811/5。补足第二条后 `pnpm test:coverage` 全量 812 通过、5 条件跳过，类型、ESLint、Prettier 和差异检查退出 0。P4 构建和 70 个浏览器用例仍适用，独立开启真实 Electron 验证分屏、关窗重开和 MCP 交互共 3 项全部通过。无新增页面错误。
- 并发复核首次达到已完成线程上限，释放六个结束的线程后派单成功。加 P4 的初始断言调整、P5 的回归补正、P1 探针三次，合计 6/15。记录 Windows 静默进程需先输出的平台限制，终止后迟到帧只在手工注入复现，实机 0/201。 Codex 验收通过。

P5 `53c31a4` 与 `round-5-p5` 已核对。

## P6 重构

06:55 起 · 触发依据为两份相同定位规则和在途规格兼容性退化。Codex 评审当前边界、依赖和入口，分项验收。浏览器注入方法在两次 page.evaluate 中各检查一次，提取独立函数还需跨上下文传参，成本超过重复的两行，保留。

### 1. 顶栏提示定位

- [快速切换](../../../apps/desktop/e2e/session-quick-switch.spec.ts)先增加更新和新输出同时出现、独立清除的浏览器护栏，原版和新版均通过。合并[工作区](../../../apps/desktop/src/renderer/styles.css)和[更新](../../../apps/desktop/src/renderer/settings/update-settings.css)完全相同的六项几何属性。颜色分别使用信息和成功令牌。回滚点 `53c31a4`。
- 生产 Chromium 151 在浅深色、360/420/1280 宽度、关闭/悬停/展开共 18 个组合中，对照坐标、偏移、尺寸、圆角、命中和颜色，前后逐值相等，6×6，页面错误 0。CSS 541642 → 541607 B，JS 727598 B。行为与[测试矩阵](../../development/testing.md)相同。无权限、状态与持久化变动。
- `pnpm test:e2e` 70/3、`pnpm build`、`git diff --check` 均退出 0。首轮并行 `pnpm verify` 退出 1，真实 PowerShell 的 Write-Output 在原 10 秒等待后状态仍为 running，811 通过。单跑原用例 3.17 秒通过，随后串行全面复验。`pnpm verify` 退出 0，812 通过、5 条件跳过，格式、链接、Lint 和类型通过。测试源码、超时与断言均沿用原值。自愈 +3，含两次本地对照脚本语法调整及一次 PowerShell 复验，共 9/15。Codex 本项验收通过。

- 额外执行 `openspec validate --all --strict --json` 退出 1。17 项主规格和 REQ-003 均通过。在途的文件传输草案遗漏第 2 轮拆出的 6 个场景，状态正文 732 字符。更新草案原有的 DesktopApi 正文 528 字符。已向用户说明。仅整理这两份增量的结构，按原提案核对，并保留各自的实施条件。

07:05 · `e310e98` 与 `round-5-p6-1` 一致。

### 2. 在途文件传输增量的场景完整性

07:06 · [TD-002](../TECH_DEBT.md) 的 [MCP 增量](../../../openspec/changes/add-terminal-file-transfer-and-status/specs/mcp-session-sharing/spec.md)必须能保留第 2 轮整理的主规格场景。比较两版所有要求、场景名、原增量每条 WHEN/THEN 和正文分句。旧版漏了 4 个脱敏、2 个就绪场景。按任务 4.4 恢复主规格的跨页脱敏范围，移出已在草案内规定的本地状态、恢复及失同步指引。保留草案要求的先观察后执行。主规格与运行入口的当前指引、[连接指南](../../guides/connect-external-client.md)在是否先观察上有差异，已告知用户，第 6 轮核实。

- 草案 17 → 23 个场景，状态正文 732 → 472 字符，缺失、重名、原场景或分句丢失各 0。`openspec validate add-terminal-file-transfer-and-status --type change --strict --no-interactive --json` valid=true，`instructions apply` 原 49 项仍待实施。差异、主规格与工程代码一致性检查退出 0。沿用 P6.1 工程结果，回滚点 `e310e98`。Codex 本项验收通过。

07:07 · `8c2bce0` 与 `round-5-p6-2` 一致。

### 3. 应用更新的受限入口

- [更新增量](../../../openspec/changes/add-github-app-updates/specs/desktop-runtime-assurance/spec.md)的 DesktopApi 正文 528 → 439 字符。单独检验已声明的更新操作范围，保留原文限制。原 8 个场景、正文分句和已有主规格场景逐项对照，遗漏与重复均为 0。回滚点 `8c2bce0`。
- `openspec validate add-github-app-updates --type change --strict --no-interactive --json` valid=true，`instructions apply` 原 17 项中仍待 6.1 和 6.2。`openspec validate --all --strict --no-interactive --json` 从 18/20 变为 20/20，`git diff --check` 退出 0。P6.1 后的改动限于两份在途增量和记录，工程验证仍适用。Codex 本项验收通过。

P6 结果 DONE。三项均有独立对照，组件调用、IPC、配置与依赖无差异，无需修改领域定义、架构或用户指南。Codex 验收通过。

P6 `be8062d` 与 `round-5-p6` 已核对。

## 整轮验收

07:10 · `surface-hidden-session-activity` 的 4 份规划、3 项已勾选任务与 3 个场景对应，`validate --type change --strict`、`instructions apply` 和 `git diff --check` 退出 0。状态 all_done、remaining=0。核对固定入口与逐项标记、三项真实 Electron、失败和重载回归、指南与矩阵。Codex 整轮验收通过。

- 按 `spec-driven` 将 [增量](../../../openspec/changes/archive/2026-12-28-surface-hidden-session-activity/specs/desktop-terminal/spec.md) 合到 [desktop-terminal](../../../openspec/specs/desktop-terminal/spec.md)。逐字对照目标要求和新增的两个场景，其余主规格文本与顺序一致。严格复验后移入[归档](../../../openspec/changes/archive/2026-12-28-surface-hidden-session-activity/tasks.md)，含 .openspec.yaml 共 5 份文件的 Git 对象与移动前一致。归档后 `openspec validate --all --strict --no-interactive --json` 19/19，桌面单项、内部链接和差异检查均通过。
- Vitest 810 → 812，浏览器 69 → 70，5、3 项条件跳过，后者已单独运行。覆盖率（语句/分支/函数/行）85.54/81.38/84.49/88.43 → 85.57/81.39/84.55/88.47%。Renderer 最高复杂度 55，重复率 3.52%。
- 构建 593/56/2290 → 356/36/1240 ms，JS 727450 → 727598 B，CSS 541509 → 541607 B。生产首屏 1232、80、56、60、44 ms，中位数 68 → 60 ms，单机短样本。新增需求已交付、P6 有等价整理，空轮 0/2。下一轮核对外部客户端首次操作所需的上下文与就绪提示。
