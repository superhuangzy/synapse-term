# 第 1 轮过程记录

2026-12-28 02:45 +08:00 起。以下时间均为北京时间。分支 `auto/round-1`，自 `origin/master` 的 `3d7c56cb65d904fb854b2d7ece179049c3c2a611` 开始。方向与参数见[运行状态](../STATE.md)。

## P1 调研

- 02:45–02:47 总控检查 `git fetch origin`、远端 HEAD、工作树、历史、标签和项目台账。首次运行，旧地图 [#12](https://github.com/superhuangzy/synapse-term/issues/12) 及子项均已关闭。交付分支从最新主线建立，轮次与持续集成使用本地 auto 分支。
- 02:48 分派 Kant 用 research 对比同名终端检索与切换，限本轮调研文件，要求可追溯的一手来源和证据缺口。总控负责同场景本地验证与决策。
- 运行环境为 Windows x64、Node 24.24.0、pnpm 10.28.1、OpenSpec 2.4.2。系统 Node 26 超出项目范围，nvm 未安装，按进程切换到已缓存的 Node 24。

- 02:53 总控在生产 Renderer 的 Chromium 151.0.7922.34 打开 `?sessions=5&stale=1`，用右键菜单将第 2、4 项改名为「构建日志」。`Ctrl+Shift+O` 后输入名称，两项均显示「构建日志 / Git Bash / 终端运行中」，选项的无障碍名称相同，关闭按钮也同名。输入 `SESSION-4`、启动失败、运行中分别得到 0 项，`failed` 命中第 1 项，Git Bash 命中 5 项。取消后写入记录为空，无页面错误。
- 02:55–03:00 复核 Kant 的[调研报告](../RESEARCH/round-1.md)，核对 Windows Terminal 的切换预览、朗读代码和 VS Code 的序号检索，以及 #20233、#20892、#8473、#224373 原帖。前者用户需逐一切入确认，后者示范提供名称外的辨认线索。本项目维持 Enter 提交，方向键仅浏览。
- [操作优先级](https://github.com/superhuangzy/synapse-term/issues/13#issuecomment-6230755196)与[导航决议](https://github.com/superhuangzy/synapse-term/issues/17#issuecomment-6245172337)提出 ID 和状态可检索，旧地图与工单均以 NOT_PLANNED 关闭。它们只提供历史线索，当前主规格只约束按 ID 提交、候选与当前项可分、筛选和归焦。缺少误选频率与读屏硬件实测。

### 同口径基线

- `pnpm verify` 退出 0，格式、链接、Lint、六个工作区类型检查通过，Vitest 794 通过、5 条件跳过（3 个 Git Bash、2 个 macOS Zsh）。`pnpm test:coverage` 退出 0，语句 85.33%、分支 81.31%、函数 84.07%、行 88.24%。已有 jsdom canvas 与 ConPTY AttachConsole 诊断，断言均通过。
- `pnpm test:e2e` 使用独立结果目录，退出 0，66 通过、3 个真实 Electron 场景默认跳过。`pnpm build` 退出 0，Vite Main / preload / Renderer 分别 399 / 54 / 1690 ms，Renderer JS 726372 B、CSS 541294 B，已有大块告警。Chromium 生产预览 1280×720、5 个 Session、同页访问 5 次 FCP 中位 64 ms（1272、84、64、52、56），仅供观察。
- Renderer 非测试、非声明 TS/TSX 共 57 文件。ESLint complexity 最大 83（use-workspace-shortcuts），全部会话文件最大 10。去空行与首尾空白，每 6 个连续相同行跨文件或文件内的重复块覆盖 315/8890 行，按行去重计 3.54%。项目未设复杂度和重复率阈值。

03:00 · P1 结果 DONE。Codex 验收通过，外部来源可查且本地障碍可复现。自愈 0/15。下一步核对已生效和在途变更。

P1 提交 `1d60f51`，已核对 `round-1-p1` 指向。

## P2 收集

- 03:03 总控复核 `openspec context --json`、`list --json`、`list --specs --json` 和归档清单，均退出 0。17 项能力中，desktop-terminal 已承诺提交前仅浏览、按 ID 选择和终态项可查看。interaction-feedback 约束窄宽和关闭确认，split-pane-layout 决定选择后聚焦或换绑。现有[工作区改进](../../../openspec/changes/archive/2026-12-15-improve-terminal-workspace-reliability/design.md)已交付基础键盘操作。
- [应用更新](../../../openspec/changes/add-github-app-updates/tasks.md)余两项外部验收，[文件传输与状态](../../../openspec/changes/add-terminal-file-transfer-and-status/proposal.md)尚未实施，二者均与本次查找行为无重叠。`gh issue list --state open` 为空。
- [弹层](../../../apps/desktop/src/renderer/sessions/all-sessions-popover.tsx)的过滤与候选更新共用同一函数，选择与关闭交给 [workspace-overlays](../../../apps/desktop/src/renderer/workspace/workspace-overlays.tsx) 按 ID 处理。把同名辨认、ID 查找和可读状态筛选合为 [REQ-001](../BACKLOG.md)。现有选项旁的状态与输入法测试复用。旧工单中的整套页面改版超出本次障碍，后续按具体路径复核。
- [TD-001](../TECH_DEBT.md) 仅跟踪键盘路由复杂度，待 P6 审查。轮前无门禁失败。结果 DONE，Codex 验收通过，新增候选 1 项，未新增缺陷。

P2 提交 `2163bfb`，`round-1-p2` 已核对。

## P3 评审

- 03:04–03:08 总控选中 REQ-001。已有改名和上下键，但用户事先没改名时，同名项缺少可核对身份。最强反对意见是额外信息挤压名称，且搜索一个字符可能误匹配大多数 UUID。决定仅给同名项补足能区分的末位，按完整列表计算，ID 片段从 4 位开始。窄窗若不能辨认就调整布局。保留所有旧检索与完整 ID 选择，排除内容预览和新增外部能力。失败可回退弹层、样式、配套用例与指南，并逆向恢复新增条目。
- 单上下文下采用 grilling 和 domain-modeling 核对正常路径、目标变更、空结果与权限。身份来自已有摘要，可逆呈现无需新增术语、ADR 或决策地图。涉及用户的「找到已有 Session」与开发者的「工作区回归矩阵」。其余文档检查既有工作区快捷键、受限 preload 和显式 Sharing。
- `identify-sessions-in-quick-switch` 执行 `openspec new change` 与各产物 instructions，逐次读取依赖并核对正文。ID 与状态查找对应 1.1，同名与关闭对应 1.2，布局与边界对应 1.3，集成门禁对应 2.1。`openspec status --change … --json` 返回 isPlanningComplete=true、4/4 done，`openspec validate … --type change --strict --no-interactive --json` 为 valid=true、0 issues，`openspec instructions apply --change … --json` 为 ready、0/4、无缺件。三项退出码均为 0。
- 结果 DONE，Codex 验收通过。规划独立提交后由 Codex 实施（含验证与文档超过 3 个项目文件）。

P3 提交 `488c989`，`round-1-p3`、四份规划正文和任务均与开工版本相符。

## P4 实施

- 03:09–03:12 Codex 在弹层公开入口执行 1.1。旧实现搜索 `SESSION-20`、`N-20` 和「已退出」均返回空列表，`EXITED` 原有行为通过。引入 ID 匹配后，短词 `abc` 先误选 `xyz-abc`，限定片段长度后 11 项通过。Chromium 用指南步骤查「启动失败」和 `FAILED` 各 1 项、「运行中」4 项、Git Bash 5 项、名称 1 项、空白恢复 5 项。完整 ID 仅选择第 4 项，状态变化使候选消失时 Enter 无操作。
- 03:13–03:16 执行 1.2。组件的同名项未显示 `a1234`，420×640 实测两个选项与对应关闭控件分别同名。用筛选前的同名集合计算后缀，按完整 ID 提交。弹层测试 12 项、工作区快速切换 E2E 3 项通过，覆盖碰撞、唯一名、筛选后身份、关闭第 2 项并取消、输入法、20 项、空结果、焦点和零终端写入。更新[工作区指南](../../guides/terminal-workspace.md)「找到已有 Session」与[测试指南](../../development/testing.md)「工作区回归矩阵」。
- 03:17–03:20 执行 1.3。Chromium 151 下创建两个长中文同名项，第二项带已共享与有新输出提示。360×600、420×640、1280×720，浅深色共六组，无横向溢出和中心点击遮挡，名称最窄 102 px，ID 最低对比度 13.58∶1，焦点环最低 6.70∶1。深色搜索提示原为 3.24∶1，复用主题次要文字色后深色 6.12∶1、浅色 6.91∶1。视觉复验 1 次，预算剩余 14。无控制台错误。同步查询不发请求，无异步重试或加载态。
- 03:20–03:31 执行 2.1。`pnpm verify` 退出 0（格式、链接、Lint、类型通过，801 通过，5 项按平台条件跳过）。`pnpm test:coverage` 退出 0，语句 / 分支 / 函数 / 行为 85.37% / 81.37% / 84.10% / 88.27%。既有 jsdom 与 ConPTY 诊断同基线。`pnpm build` 退出 0，原有体积提示仍在。`pnpm test:e2e` 退出 0，67 通过、3 个 Electron 套件默认跳过。另用独立用户目录的真实 Electron 43.2.0 创建两个同名 PowerShell Session，420×640 搜「运行中」、核对不同后缀、粘贴带空白的大写完整 UUID、按 Enter、按另一 ID 的后 5 位查找并取消关闭，目标、活动窗格与两项数量均正确，页面错误 0。读屏硬件未实测。
- 检查 `CONTEXT.md`、ADR-0001/0013/0020、架构与安全边界，弹层仅消费现有摘要，沿用既有回调，未增加 IPC、依赖、持久化、授权或对外能力。工作区快捷键与新输出标记契约仍适用。`openspec validate identify-sessions-in-quick-switch --type change --strict --no-interactive --json`、`git diff --check` 均退出 0，apply 为 all_done、4/4。结果 DONE，Codex 验收通过，已实现，待整轮验收。

P4 提交 `e6ee989`，`round-1-p4` 已核对。P4 台账首轮格式检查提示一处空白，格式化后复验通过，另计 1 次。

## P5 修复

- 03:34–03:44 按轮初 `3d7c56c` 由 Planck 和 Huygens 独立执行 Standards 与 Spec 审查。总控重放 20 项重复浏览和筛选，确认第 3 项原始焦点，排除一次检查误报。双轴意见和资源计数见[缺陷记录](../P5-1.md)。
- 03:44–03:52 Codex 重现 FIX-001，先红后绿，补充 E2E 的取消归焦和清空顺序断言。Hubble 独立复核通过。`pnpm verify` 退出 0，802 通过、5 条件跳过。`pnpm test:e2e` 退出 0，67 通过、3 默认跳过。`pnpm build`、严格校验和 `git diff --check` 均退出 0。

03:56 · `pnpm test:coverage` 退出 0，真实 Electron 复验通过。临时 Mock 构造 20 个同名项，ID 仅前两位不同，360×600 下全部后缀可区分且无横向溢出，上键和 Enter 选中第 20 项。初次把 Mock 名称模板误写成 ID 模板，核实实际名称后重测。两处临时检查修订（压测初始焦点与名称夹具）分别计 1 次，FIX-001 修复 1 次，本轮累计用 5/15，目标红灯不计。结果 DONE，Codex 验收通过。

P5 提交 `3f01e95`，`round-1-p5` 已核对。

## P6 重构

03:58 · 第 1 轮，周期为 3。项目未设超限阈值。Renderer 最大复杂度 83、弹层 10，均与轮初一致。重复覆盖 315/8916 行（3.53%），轮初 315/8890（3.54%）。FIX-001 为独立根因。[TD-001](../TECH_DEBT.md) 等到第 3 轮评估。仅记录，无代码差异，沿用 P5 全量验证。结果 NOT-TRIGGERED，Codex 验收通过。

P6 `7e413e5`，`round-1-p6` 已核对。第一次提交时缺少阶段参数，打标签前修正提交标题并核对两次树差异为空，计 1 次，累计 6/15。

## 整轮验收与归档

- 04:00–04:03 · 复核 4 份规划、3 个场景、4 项任务、P4–P5 证据及最终差异。`status` 全部 done，`instructions apply` 为 all_done，remaining=0。指定变更严格校验退出 0，Codex 整轮验收通过。
- 同步 [desktop-terminal](../../../openspec/specs/desktop-terminal/spec.md) 1 条要求、3 个场景，逐字比较预期全文。`openspec validate --specs` 17/17，[归档](../../../openspec/changes/archive/2026-12-28-identify-sessions-in-quick-switch/design.md)前后 desktop-terminal 严格校验均退出 0。额外全库严格模式 15/17，2 份未改动规格的警告见 [TD-002](../TECH_DEBT.md)。已确认归档清单与活动变更清单，方案和任务的相对链接可用。
- P5 至轮末仅记录与规格。沿用同代码、依赖、环境下的最终证据。格式、链接、Lint、类型与构建均退出 0。Vitest 794 → 802，Playwright 66 → 67，条件跳过分别 5、3。覆盖率（语句、分支、函数、行）85.33/81.31/84.07/88.24 → 85.38/81.39/84.11/88.27%。构建 399/54/1690 → 260/30/1260 ms，JS 726372 → 726850 B，CSS 541294 → 541395 B。FCP 1284、120、64、64、64，中位数与基线同为 64 ms。
- 04:04 · 各阶段验收通过，P3 已选中、P4 和 P5 有交付，连续空轮归零。按标签 `round-1-done` 核实合入点后开启第 2 轮。
