# 第 7 轮过程记录

2026-12-28 09:01（北京时间）起，`auto/round-7`，轮初 `3abdecad519d28ec9be995e8655d1542f851cdac`。方向为核心流程提效 / 用户体验提升。每 3 轮评估重构，连续 2 个完整空轮收敛，单项最多修复 3 次，每轮自愈预算 15，AUTO_MERGE=false。轮前基线沿用第 6 轮同环境数据，待轮末按相同口径复测。

## P1 调研

- 主题：用户关闭活动 Session 后，分屏焦点、连续操作与下一次输入的实际目标。
- 分派 Lovelace 独立调研同类产品官方资料、源码和用户原帖，写入 [round-7 research](../RESEARCH/round-7.md)，仅允许写该报告。Codex 核查本地规格、入口、调用链、回归用例和真实输入去向。
- 已核对工作区指南与 split-pane-layout 现行规格。关闭标签中的 Session 会保留空窗格并禁用其终端输入；收起空窗格与关闭窗格是两种操作。规格规定关闭后相邻窗格填充空间，但未规定关闭当前窗格后的焦点选择。
- 源码线索：use-workspace-layout.ts 的 removePane() 关闭当前焦点窗格后选取剩余布局的第一个叶子。尚需通过嵌套布局复现并确认空间填充窗格与实际输入目标。现有基本分屏、关闭、空窗格及方向移动测试已通过。结果待补。

## 阶段状态

P1 进行中。P2–P6 未开始。

### 09:29 · P1 验收

- Lovelace 已交付并结束写入。五款产品在同一任务上有分歧。复核 Windows Terminal v1.25.3551.0 的 Pane.cpp 和 tmux 3.8a 的 window.c，前者选接管区域的首个叶子，后者优先活动历史。Windows Terminal #20988 提及再次拆分，Zellij #2507 提及确认，均为各自产品的反馈。`gh issue list --state open` 为空，[本项目 #17](https://github.com/superhuangzy/synapse-term/issues/17) 也未指定后继焦点，实际偏好占比未知。
- Windows 真实 Electron 使用临时用户目录。A 向右拆出 B，B 向下拆出 C。确认「关闭窗格」后只剩 A、B，B 填满右侧，A 高亮。直接输入唯一的 echo 标记，只有 A 的终端行包含标记。夹具已移除。浏览器 Mock 同样记录到取消后写 C、确认后写 A，需再按 Ctrl+Alt+→ 才能写 B。再次拆分正常。
- 另从标签按 Ctrl+W 关闭，原位置空出，焦点在「收起空窗格」，输入 x 零写入，Enter 收起后首键写入 A。仅在开发预览中注入一次关闭拒绝，「运行错误」拦截普通字符，Escape 返回后 3 个绑定完整，继续写 C，重试成功。两组 Chromium 路径无页面或控制台错误。
- 轮前依据见[第 6 轮](round-6.md)。Vitest 812 通过、5 条件跳过，浏览器 71/3，Electron 3/3。覆盖率 85.57/81.39/84.55/88.47%，Lint、类型通过。Renderer 最大复杂度 55，重复 315/8960 行（3.52%）。本轮定向单测 65 项和浏览器 11 项通过。Node 24.24.0 重新执行 `pnpm build` 退出 0，Main/preload/Renderer 260/28/9170 ms，JS/CSS 727773/541607 B。Chromium 151.0.7922.34 生产预览 1280×720，`?sessions=5` 同页五次 FCP 为 1232、92、60、60、48 ms，中位数 60 ms。
- 夹具纠正两次，各 1 次。拆分后等新窗格就绪，失败后先识别并关闭错误层。自愈 2/15，剩余 13。无产品回滚。

P1 结果 DONE，Codex 验收通过。下一步按 OpenSpec 和需求池查重。

## P2 收集

09:31 · P1 提交 `bf41c94`，标签 `round-7-p1` 与 HEAD 一致，格式、87 份文档链接和差异检查退出 0。Codex 运行 OpenSpec 2.4.2 的 `context --json`、`list --json`、`list --specs --json`、`list --archived --json`，均退出 0。规划位于本仓库，17 项主规格，文件传输与状态（0/49）、应用更新（15/17）两份在途变更均未约定窗格折叠焦点。

- 对照 [分屏](../../../openspec/specs/split-pane-layout/spec.md) 全部 10 项要求及[原设计](../../../openspec/changes/archive/2026-12-13-add-split-pane-layout/design.md)、[工作区可靠性设计](../../../openspec/changes/archive/2026-12-15-improve-terminal-workspace-reliability/design.md)。现行约定覆盖补位、终端连续性和输入唯一目标。选择 A 时三者均正常，新增体验为让接管区域接焦。将关闭焦点窗格与收起焦点空窗格合为 [REQ-005](../BACKLOG.md)，新增 1 项。
- 仅关闭 Session 属于既有行为，复验取消、失败、确认优先级与普通输入隔离。再次拆分已通过。恢复已终止的 PTY 和滚屏涉及本地生命周期与持久化边界，缺少本项目需求依据。最近活动顺序作为同一问题的备选，交 P3。无已承诺功能失效或新增结构债证据。

P2 结果 DONE，Codex 验收通过。

## P3 需求评审与规格

09:35 · P2 提交 `b30271d`，`round-7-p2` 已核对。链接 87 份，`git diff --check` 退出 0，仅台账变化，复用 P1 同版本格式检查。

- 入选 REQ-005，变更 `focus-expanded-pane-after-collapse`。对照复现和两种产品策略，选用「用补位范围确定输入目标」。用户按最近使用习惯可能想回到 A，这是最强反例。现有方向键可改选，多叶子逐层选左侧或上方，保留空窗格的独立输入边界。此规则能在已复现流程少一次切换。若多叶子选择造成实测误写，停止交付并回退本次选择与配套文档。
- 只有成功折叠焦点窗格才选接管窗格。普通标签关闭、非焦点移除、最后一项复位、关闭未成功和待决审批沿用既有路径。仅 Renderer 布局关注该决策，现有「窗格」「布局树」「Session」已覆盖，未形成新术语或难以回退的架构取舍。无相互依赖的待定问题。
- REQ-001 至 004 已交付。历史别名、目录信息、即时预览和按提示筛选仍缺已有入口无法完成任务的记录。撤销误关涉及恢复已结束进程，超出本次可逆改动范围。
- 文档核对：普通用户依 [工作区指南](../../guides/terminal-workspace.md)「关闭会话或窗格」操作，维护者依 [测试矩阵](../../development/testing.md) 检查首键。现有[快捷键](../../reference/shortcuts.md)、架构、权限和 ADR-0001、0015、0020、0022 适用。提案、增量、设计、任务分别按 CLI 指令写入，P4 同步两个正式页面。
- Codex 核对四份正文和 5 个场景，依次对应 1.1 三窗格、1.2 反向/多叶/空窗格/失败与文档、2.1 整体验证。`openspec status --change focus-expanded-pane-after-collapse --json` 返回 isPlanningComplete=true、4/4 done。指定 change 的 `validate --type change --strict --no-interactive --json` 返回 valid=true、issues 为空，`instructions apply` 为 ready、0/3，均退出 0。仅提交规划产物和台账。

P3 结果 DONE，Codex 开工验收通过。

## P4 开发

10:06 · P3 提交 `3b516ed`，标签 `round-7-p3`。跨布局模块、工作区、回归与指南，由 Codex 执行。续跑复核 4/4 规划、严格校验 valid=true、apply ready 1/3，退出 0。

- 任务 1.1 从工作区按 Ctrl+Shift+D、Ctrl+Shift+E，确认关闭 C 后立即输入 x。原行为将唯一写入发往 session-1，期望为 mock-session-2。布局模块在原父分割另一侧选首叶，移除当前焦点窗格时传给原布局更新。重测首键、高亮、选中标签和键盘焦点通过。
- 任务 1.2 首轮反向夹具把待关的 B 当作目标，改为先记录 C 后复验。反向、嵌套、空窗格和仅关闭 Session 后收起四条浏览器路径通过。夹具修订 1 次，累计自愈 3/15，剩余 12。预期红灯不计。3 个文件定向 Vitest 84 项通过，Windows 真实 Electron 分屏测试 1/1 通过，首行命令输出只出现在补位终端，随后可重拆和重启复位。

10:10 · 任务 1.2 完成。复用浏览器建树和确认步骤，按两个方向及两类空窗格分别检查。模拟关闭返回前另一终端获焦，折叠保留该焦点。定向 Vitest 85/85、workspace-geometry 15/15，均退出 0。取消、失败、关闭等待、最后一项和审批优先级通过。同步[工作区指南](../../guides/terminal-workspace.md)与[测试矩阵](../../development/testing.md)，复核现有术语、ADR 与 P3 文档清单。对 1 至 7 叶、两种方向的 10067 棵不可变布局树，按折叠后实际提升的子树核对 68508 次移除，顺序、首叶及不存在的目标符合约定。

- 生产预览 Chromium 151 在 360×600、420×640、1280×720 浅深色下分别拆分后缩窗，先取消，再确认期间加入审批。确认和审批均拦截字符，拒绝后仅向 B 写入 x 一次。焦点轮廓 2px，浅色 #1d4ed8、深色 #93c5fd。页面、控制台及未处理拒绝 0。截图保存在本地忽略目录 `.tmp-iteration/pane-<主题>-<宽度>-<阶段>.png`。未实测 macOS 原生键盘、输入法、非美式键盘与读屏硬件。
- 10:16 · `pnpm build` 退出 0，Main/preload/Renderer 484/85/1790 ms，JS/CSS 727952/541607 B，保留已有大块提示。`pnpm test:e2e` 退出 0，76 通过、3 条件跳过。第一次与浏览器并行的 `pnpm verify` 退出 1，格式、87 份链接、Lint 与 6 个包类型通过，814 通过、5 条件跳过，1 项在 session-actor.test.ts:183 得到 observation_only。期间另有既有 ConPTY AttachConsole 和 jsdom canvas 输出。
- 单文件隔离诊断时，仅在内存将等待写入的轮询间隔设为 125 ms，102 ms 收到 timeout、129 ms 才观察写入，同一断言失败。原始记录未含 reason，调度超时为可复现解释。恢复原轮询和断言，单文件 39/39，退出 0。按 Vitest 配置中的 Windows 负载提示将门禁串行化，复验占 1 次，自愈 4/15，剩余 11。

10:22 · 任务 2.1 完成。Windows、Node 24.24.0 串行 `pnpm verify` 退出 0，格式、87 份 Markdown 链接、Lint、6 个包类型检查通过，Vitest 102 个文件 815 项通过，4 个文件 5 项平台跳过。`pnpm test:coverage` 退出 0，815/5，语句、分支、函数、行 85.57/81.45/84.56/88.48%。两次均有既有 jsdom、ConPTY 诊断。`SYNAPSE_TERM_ELECTRON_E2E=1 pnpm test:e2e apps/desktop/e2e/electron-` 退出 0，全部 3 项通过。对照 P3 逐文件检查，业务改动仅在两个 Renderer 文件，沿用已有布局和输入更新，未新增订阅、外部契约或依赖。五个场景均有操作证据。`git diff --check`、指定变更与全库严格校验、status、instructions apply 均退出 0，规划 4/4、valid=true、20/20、all_done、剩余 0。

P4 结果 DONE，Codex 验收通过。REQ-005 已实现，待整轮验收。

## P5 规范、规格与运行复核

- P4 提交 `025109d`，标签 `round-7-p4`。Galileo、Godel 分别从 P3 基点审查规范和规格，Sagan 复核修正后的差异。Codex 复现并修复三个 P1。FIX-009 防止按钮把重复 CR 交给新终端。FIX-010 保留被遮挡审批的截止时间、裁决状态及焦点。FIX-011 让待决关闭先结算再显示独立运行错误。详见[红绿记录](../P5-7.md)。
- 独立终审通过。Vitest 全量与构建通过，Chromium 浅深色和 360 至 1280 像素视口检查通过。另发现关闭唯一窗格且仍有隐藏 Session 的行为与主规格分歧，登记 [REQ-006](../BACKLOG.md)。该路径没有相邻窗格接管，修正留待复核入口和兼容性。
- [工作区指南](../../guides/terminal-workspace.md)补方向键及恢复入口，[测试矩阵](../../development/testing.md)补覆盖条件。继续使用 [CONTEXT](../../../CONTEXT.md) 的既有术语，Renderer 仍按 ADR-0001、0015、0020 与 Main 交互，文档归属依 ADR-0022。无新增领域概念或需要持久记录的架构取舍。
- P5 完整门禁在 Windows、Node 24.24.0 串行通过。`pnpm verify` 执行格式、链接、Lint、6 个包的类型检查、Vitest 820/5。`pnpm test:e2e` 为 77/3。设置 `SYNAPSE_TERM_ELECTRON_E2E=1` 后执行 `pnpm test:e2e apps/desktop/e2e/electron-`，MCP 审批、分屏与窗口生命周期共 3/3。Build、coverage 同样退出 0。最终证据见本地忽略目录 `.tmp-iteration/r7-final-*.log`。
- 生产预览复验关闭唯一可见窗格且有两个隐藏 Session，自动聚焦 B，首键只写入 B。仅关闭标签同样自动聚焦 B。仅有一个 Session 时关闭后零写入。确认文案符合现有实现。主规格的最后窗格条款与实现的唯一 Session 判定存在范围差异，交 REQ-006 评估。
- FIX-009、010、011 分别使用 1、2、1 次修补，E2E 格式返工 1 次，自愈累计 9/15，剩余 6。Sagan 的终审为独立差异复核，门禁由 Codex 执行。

P5 结果 DONE，Codex 验收通过。

## P6 重构评估

- P5 提交 `e74ca58`，标签 `round-7-p5`。FIX-009 延续第 4 轮跨焦点重复按键的根因，触发 [TD-001](../TECH_DEBT.md) 复核。
- Renderer 最大复杂度 55 → 55，键盘捕获函数 48 → 47，内层分派保持 24。57 个生产 TypeScript 文件，重复覆盖 315 行，非空行 8960 → 8978，重复率 3.52% → 3.51%。同口径使用 ESLint complexity 与 6 行重复窗口。覆盖率四项均高于轮前。
- 事件仍在同一个捕获点判定，三条按钮路径的回归均通过。现阶段拆分分派会让弹层与终端的先后判断跨模块，未发现能带来可验证等价收益的改动。沿用 P5 验收的版本和门禁。

P6 结果 NO-CHANGE，Codex 验收通过。

## 轮末验收与归档

- P6 `416ecf0`，标签 `round-7-p6`。归档前指定变更严格校验通过，4/4 规划与 3/3 任务完成，apply 为 all_done。同步 [split-pane-layout](../../../openspec/specs/split-pane-layout/spec.md) 后主规格严格校验 17/17。[归档](../../../openspec/changes/archive/2026-12-28-focus-expanded-pane-after-collapse/tasks.md)保留原产物，CLI 报告 specsUpdated=false。按归档前后正文逐字复核，仅新增一项要求及五个场景。单项严格校验通过，全库 19/19，另两份在途变更各自保留原进度。
- 归档首次准备时 PowerShell 路径分隔符转义失败，尚未写入，改用字符码并核实目标后复验，占一次工具返工。自愈累计 10/15，剩余 5。无回滚。
- Windows、Node 24.24.0 的 Vitest 812/5 → 820/5，浏览器 71/3 → 77/3，真实 Electron 3/3 → 3/3。语句、分支、函数和行覆盖率 85.57/81.39/84.55/88.47% → 85.63/81.49/84.69/88.53%。Lint 与类型均通过。原有 ConPTY 和 jsdom 诊断仍可见。
- 构建 Main/preload/Renderer 260/28/9170 ms → 253/29/1110 ms，JS/CSS 727773/541607 → 727983/541607 B。保留原有 Vite 大块提示。相同生产预览 Chromium 151、1280×720、5 个 Session 的 FCP 首轮五次为 344、124、104、76、76 ms，中位数 104 ms。单独复测 268、120、60、64、56 ms，中位数 64 ms。轮前中位数 60 ms，缓存、调度和机器负载影响显著，未据此推断性能提升。
- REQ-005 已交付，新增需求和修复均有实质变更。P1 至 P6 Codex 验收通过，连续空轮 0/2。下一轮先核对 REQ-006 的四种关闭与恢复路径。
- 原生操作证据来自 Windows。macOS 原生输入、输入法、非美式键盘及读屏硬件未实测。
- 16:07 · 归档后复跑 `pnpm verify` 退出 0，88 份 Markdown 本地链接、格式、Lint、类型通过，Vitest 820/5。核对历史后更正能力索引中第 6 轮的归档提交为 `3abdeca`。轮末 Codex 验收通过。
