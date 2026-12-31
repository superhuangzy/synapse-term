# 第 10 轮过程记录

2026-12-28 22:36（北京时间）起，`auto/round-10`，轮初 `2f84de1e73d4342be1013fdc299f1dcee39c4f2a`。方向为核心流程提效 / 用户体验提升，3 轮一次重构复核，连续空轮 0/2，单项最多修复 3 次，自愈预算 15，AUTO_MERGE=false。

## P1 调研

- 22:36 · 第 9 轮分支、集成分支和 [轮末标签](round-9.md) 一致，`origin/master` 仍为 `3d7c56c`。Windows、Node 24.24.0、pnpm 10.28.1，同一代码与环境沿用轮末测量。Vitest 829/5，浏览器 86/3，真实 Electron 3/3。覆盖率（语句/分支/函数/行）85.73/81.69/84.73/88.58%。格式、94 份文档链接、Lint、类型通过。Renderer 57 个文件、8968 非空行，重复 311 行（3.47%），最大复杂度 55，键盘 47。构建 Main/preload/Renderer 246/36/1330 ms，JS/CSS 728032/541714 B。Chromium 151、1280×720、5 个 Session 生产预览 FCP 五次中位 60 ms。
- 22:37 · [REQ-009](../BACKLOG.md)。CodeBuddy 2.191.6 用独立上下文查找同类产品取消命令面板时的焦点目标、用户原帖和可访问性指引，交给 Codex 核实后落盘。Codex 按设置控件、活动终端、空窗格查证 Esc、同一快捷键、遮罩和执行命令的差异。初次本地检索脚本引号错误，改正后读取成功，自愈 1/15。

- 23:20 · CodeBuddy 独立报告退出 0。Codex 复查 GitHub 官方版本、用户原帖、W3C APG 和项目 #17、#19、#21 决议。将 VS Code 旧版源码更新至 1.151.1，沿 Windows Terminal 1.25 的关闭回调核实活动标签。复查中修正正则、MCP 工作区文件路径、GraphQL 断开改 REST、源码查询脚本引号及 Windows Terminal 动作文件路径，累计自愈 6/15。[调研报告](../RESEARCH/round-10.md)
- 23:21 · `node .tmp-iteration/r10-cancel.mjs` 退出 0。生产预览 920×675，10 种来源各做 Esc、同键与遮罩，搜索框输入「切换」再取消。终端和终端查找各前两种回到活动终端，x 只写一次，遮罩后落在 body 且丢键。分屏空窗格与有隐藏会话的单个空窗格同样只有前两种归焦，三种均零写入。零会话从「快速新建终端会话」打开，设置从返回、分类、有效输入或临时移除和禁用的输入打开，18 次都回到 body。失效两项是人为模拟。新建、返回、查找三个执行对照均由命令接管。两种界面临时插入模拟审批均能在超时后回到搜索框，零写入。日志 `.tmp-iteration/r10-start.log`。

P1 结果 DONE。Codex 验收通过，区分取消、执行和已有模态层接管，交 P2 归类。

## P2 收集

- 23:25 · P1 提交 `ca8211c`，标签 `round-10-p1`。Codex 将设置导航、编辑框、零会话与遮罩失焦合并到 [REQ-009](../BACKLOG.md)，新增编号 0。[OpenSpec 主规格](../../../openspec/specs/command-palette/spec.md) 的工作区 Esc 归焦已有实测，取消目标的扩展交 P3。审批优先、确认接焦、执行命令和终端查找作为回归对照。
- `openspec context/list` 确认仓库内的 17 份主规格，文件传输 0/49、应用更新 15/17。核对面板原设计、分屏与设置规格、领域术语、#19 和 #21 的已决范围。两份在途变更各自独立。原有快捷键文案与设置的差异已经说明，随本项更新。未发现单独要移交 P5 的既有 Esc 回归。

P2 结果 DONE。Codex 验收通过。

## P3 评审与规格

- 23:27 · P2 提交 `d74e418`，标签 `round-10-p2`。入选 [REQ-009](../BACKLOG.md)。用户可用 Esc 绕过工作区的遮罩问题，在设置中仍须重新定位。全部回到来源会把查找框当作输入目标，与现有工作区 Esc 约定冲突。采用按当前界面恢复的最小方案。即时预览、最近使用及目录检索没有新增项目证据。一次本地规划读取脚本括号错误，在执行前修正，自愈 7/15。
- 23:29 · 从能否继续操作、首键去向、失效控件和模态层优先级依次核对。非空工作区走既有终端或空窗格路径，设置或零会话恢复原控件，失效时回到当前分类或快速新建按钮。执行命令由接管方决定。局部交互可逆，复用 `CONTEXT.md` 术语与 ADR-0001、0013、0015、0022。误投或抢焦则撤回本项。
- 23:31 · `restore-focus-after-palette-cancel`，仓库内 `spec-driven`。仅修改 `command-palette` 的 Palette Open and Close，3 个原有场景加 6 个新场景。用户按[快捷键](../../reference/shortcuts.md)查三种取消方式，开发者按[测试矩阵](../../development/testing.md)核对首键、选区和权限边界。任务 1.1 覆盖工作区和空窗格，1.2 覆盖设置与零会话、审批和执行，2.1 全量回归与真实 Electron。
- `openspec status --change restore-focus-after-palette-cancel --json` 规划 4/4，`validate --type change --strict --no-interactive` 通过，`instructions apply` 为 ready，0/3。正文与输出路径逐份复核，正式交付文件与 P2 一致。

P3 结果 DONE。Codex 验收通过。

## P4 实现与边界复查

- 23:32 · P3 提交 `417b679`，标签 `round-10-p3`。Codex 负责跨组件焦点、测试、文档。`spec-driven` 已读取 4 份材料，0/3，公共验证走真实键鼠、可访问控件与输入记录。任务 1.1 从终端查找打开面板，点击遮罩后 x 在旧版实收空数组，修正默认移焦后重复 3 次只写入首个 Session 一次。开发版 12 组工作区对照验证终端、查找、单个及分屏空窗格，空态零写入。更新[快捷键](../../reference/shortcuts.md)及[验证矩阵](../../development/testing.md)。
- 23:38–23:49 · 任务 1.2 依次复现前景色输入、当前分类、零会话快速新建入口失焦，各项改后通过，选区末位 6 可续写为 7。开发版与生产版各 30 项对照、命令面板 8 项、`pnpm verify` 829/5、`pnpm build`、全量浏览器 89/3、真实 Electron 3/3 首次通过。`.tmp-iteration/r10-p4-*` 为中间版本。CodeBuddy 从 P3 差异做两路只读复核，Standards 无硬性违规，采纳焦点参数和来源命名建议，保留现有可访问标记并以两个回退断言覆盖。Spec 提醒提示栏可能丢焦。
- 23:50 · 生产预览在提示、空结果和搜索图标按下后焦点都落到 body。模拟审批超时后仍是 body。撤销 1.2 的完成标记。回归先因搜索框失焦失败，复用面板按下事件保持搜索框焦点，输入框内保留原生选区。该用例连过 3 次。修正格式、选择器查询引号、诊断脚本中禁用选项的点击方式和设置下查找选项的范围，累计自愈 11/15。
- 23:53 · 规格中审批卡片优先场景在更早的按键时序仍有缺口。真实 Esc 在生产和开发预览中均偶发关闭面板。用 `node .tmp-iteration/r10-race.mjs` 和 `dev` 参数在首次接焦后立即投递合成 Esc，均第一次就观测到卡片仍在、面板消失，超时无法归焦。暂停 1.2，补记原承诺所需的焦点保护和时序验证，核对方案后再调整快捷键。

- 23:54 · P3 设计补充核对。原 9 个场景与任务范围适用，`openspec status` 规划 4/4、指定变更严格通过、`instructions apply` 为 ready，1/3，已逐项复核场景、文档与回退办法。96 份文档链接、格式和差异检查通过。Codex 验收通过，恢复任务 1.2。

- 23:55–23:58 · P3 补充提交 `38886bf` 与 `round-10-p3-r1` 指向一致。新回归在卡片接焦后立即派发 Escape，旧处理器关掉了面板。将原快捷键订阅改为同次布局生效，清理仍用同一捕获参数。修正后重复 3 次通过。开发和生产各 12 次接焦抢按、10 组点击和审批组合、30 组取消对照均通过。输入选区、终端和空窗格、禁用选项、超时、执行命令连续可用，额外写入为零。命令面板浏览器 9/9。CodeBuddy 复查规格无遗漏。Standards 怀疑缺少变更，`git ls-files` 与 `git show HEAD:openspec/changes/restore-focus-after-palette-cancel/specs/command-palette/spec.md` 确认五份文件及 9 个场景均已在 P3 提交，待轮末同步，排除误报。
- 2026-12-29 00:00 · Windows 125% 缩放，隔离实例 `node .tmp-iteration/r10-native.mjs`，初次同步 `check()` 早于异步保存。改成单击并等待控件及设置回读，自愈 12/15。1280×720 浅色、420×640 深色，三条取消路径均可用原选区替换前景色末位，退出自定义配色后终端实收六行标记，均在 Alpha。关闭 Alpha 窗格后空态输入 x，显式切换前 Beta 只有启动标记，切换后收到 final。错误 0。图像与日志 `.tmp-iteration/r10-win-*`。
- 00:06–00:21 · 任务 2.1。`pnpm verify` 退出 0，829 通过、5 条件跳过，Lint 和类型通过。`pnpm build` 为 258/29/1130 ms，JS/CSS 728396/541714 B。`pnpm test:e2e` 90 通过、3 跳过。另启 `SYNAPSE_TERM_ELECTRON_E2E=1` 的三个 Electron 用例，分屏曾报关闭超时，单独跑 3 次也有 1 次失败。跟踪和错误快照见 `.tmp-iteration/r10-split-failed/` 和 `r10-split-again/`。排除并发负载后串行整套复验 3/3 通过，追加一次排查，自愈 13/15。独立的首段输出前立即关闭仍可稳定复现，转 P5。`r10-matrix.mjs fixed` 生产预览，浅深色三尺寸、反色、无效值和中灰共 12 组，文字最低 4.630:1、选中轮廓最低 3.926:1。键鼠改选和空结果通过，溢出、隐藏与页面错误均为零。保留既有 ConPTY、canvas 和 Vite 提示。
- 00:22 · `pnpm format:check`、`pnpm docs:check`（96 份）、`git diff --check` 和目标变更严格校验通过。按 9 个场景逐项核对 `.tmp-iteration/r10-*-green.log` 与真实 Electron 记录。任务 3/3，`instructions apply` 为 `all_done`。对照[工作区指南](../../guides/terminal-workspace.md)、[架构](../../architecture/architecture.md)、[安全说明](../../security/security.md)及既有术语、ADR。局部焦点恢复沿用同一动作与权限，文档仅更新快捷键和测试矩阵。

P4 结果 DONE，Codex 验收通过。REQ-009 已实现，待整轮验收。

## P5 缺陷复核

- 00:25 · P4 提交和标签 `round-10-p4` 均为 `114f96a`。CodeBuddy 两个只读上下文分别复核命令面板变更和 Windows 快速关闭的失败证据，Codex 独立检查终端服务退出、超时、资源与重试。

- 00:27–00:39 · 两份复核均退出 0，排除查找框取消后焦点的误报。[FIX-019](../P5-10.md) 在 `114f96a` 红灯。`node .tmp-iteration/r10-close.mjs 0 4` 四次全部超时，`ready 4` 全部成功。`r10-pty.mjs` 直接观察三组进程消失和通知时间。脚本完成六次测量后 Node 仍存活，核实命令、创建时间与父进程后只结束诊断实例，三个子宿主随之退出。日志 `r10-{early,ready,raw}.log`。
- [Session 生命周期](../../../openspec/specs/terminal-sessions/spec.md)要求撤销、退出证据、有限等待与重试。按 ADR-0001、0003、0004、0020 仅调整终端服务的 Windows 默认期限。维护者在[测试矩阵](../../development/testing.md)核对 1,500 和 2,500 ms。用户仍按[排障指南](../../guides/troubleshooting.md)重试。架构、术语与安全边界沿用现有约定。
- 00:31–00:39 · 真实 Electron 无输出 PTY 与可控后端 1,500 ms 用例先红后绿，新增 2,500 ms 迟到。首轮修正通过，独立复核 `r10-p5-after.log` 退出 0，自愈 14/15。定向 62 项、分屏和静默 PTY 三轮 6 项通过。`node --experimental-transform-types .tmp-iteration/r10-sim.mjs` 模拟 win32、darwin、linux 默认及显式 0/15 ms，9 组通过。CodeBuddy 提醒 POSIX 强制结束可能晚于 1 秒，缺少实机证据。

- 00:40–00:44 · `pnpm verify`、`pnpm build`、`pnpm test:e2e`、单独启用 `SYNAPSE_TERM_ELECTRON_E2E=1` 的 Electron 全套与 `pnpm test:coverage` 全部退出 0。Vitest 830/5，浏览器 90/4，Electron 4/4。续跑时已核对覆盖率原任务退出码与日志，结果有效。日志 `.tmp-iteration/r10-p5-*.log`。
- 00:45–00:49 · `r10-resources.mjs count 3` 和 `r10-baseline-resources.mjs count 3` 均退出 0。按 Electron Main 自报 PID 做活动阳性对照，纠正按启动器 PID 测得的零计数。旧版与新版各做一次自然退出、三次有输出关闭、三次立即关闭。立即关闭超时 3 → 0，闲置后各有 4 个宿主，退出应用后均为 0。[TD-005](../TECH_DEBT.md) 跟踪资源释放。两版 `exit 7` 都被标为启动失败，转 [REQ-010](../BACKLOG.md) 查证。初版对照脚本误以为 Main 只有一个分块，按实际产物选择唯一入口后完成，自愈 15/15。后续阶段仅作首次实施。

P5 结果 DONE，Codex 验收通过。修复 1 项 P1，排除 1 项误报，另留 1 项技术债和 1 条体验线索。

## P6 重构评估

- 00:51 · P5 提交 `1487a22` 与 `round-10-p5` 已核对。第 10 轮为非周期轮。覆盖率下降，按指标复核。Vitest 排除浏览器用例，设置和零会话的原控件及回退分支主要由真实键鼠覆盖。`SessionManager` 的默认期限在各平台只走一侧，9 组模拟平台结果见 P5。复制一套 DOM 替身或对外增加平台参数都不能验证真实移焦和退出时序。窗口级快捷键复用原监听和清理。未发现新增跨包依赖、废弃入口或同源缺陷复发。
- [TD-005](../TECH_DEBT.md) 的宿主残留需要独立验证底层生命周期。调整终止顺序可能丢失最后一批输出，直接调用依赖私有方法还会绑定实现版本。选择保留 P5 的公开接口，下一轮核实上游选项。现有两版对照可作为后续验证基线。
- 轮初 → 轮末。Vitest 829 → 830 通过，5 跳过。浏览器 86 → 90 通过，3 → 4 个默认跳过的真实 Electron 用例单独运行 3/3 → 4/4。语句、分支、函数、行覆盖率 85.73/81.69/84.73/88.58% → 85.67/81.52/84.72/88.54%。Renderer 仍为 57 文件，8968 → 8983 非空行，重复 311 行，3.47% → 3.46%，最大复杂度 55，键盘 47。构建 Main/preload/Renderer 246/36/1330 → 295/31/1180 ms，JS/CSS 728032/541714 → 728396/541714 B。
- `node .tmp-iteration/metrics.mjs` 和 `node .tmp-iteration/prod.mjs fixed` 退出 0，Chromium 151 同条件 FCP 260/96/68/52/52 ms，中位数 60 → 68 ms。四种关闭路径无页面错误。格式、97 份文档链接、Lint、类型与变更严格校验通过。额外绕开项目忽略规则检查测试矩阵时，Prettier 提示表格对齐，逐行核对 P4 与 P5 的 30 行格式差异完全相同。新写台账单独检查通过。

P6 结果 NO-CHANGE，Codex 验收通过。仅记录，沿用 P5 的同版本验证。

## 整轮验收与归档

- 00:53 · P6 `fe673a9` 和 `round-10-p6` 一致。逐项核对 [REQ-009](../BACKLOG.md) 的打开、Esc、切换快捷键、遮罩、设置选区、原控件失效、空态、审批和执行，共 9 个场景。真实 Electron、浏览器和可控后端证据见 P4、P5。与 `1487a22` 相比应用和包差异为空。文档、现行术语、进程边界及架构决策复核通过。Windows 以外平台与实体读屏设备尚缺实测。
- 00:54 · `restore-focus-after-palette-cancel` 为仓库本地 `spec-driven`，规划 4/4，严格校验通过，apply 为 `all_done`，3/3，剩余 0。按归档指引将 [Palette Open and Close](../../../openspec/specs/command-palette/spec.md) 的 3 个场景扩为 9 个，另 13 个场景逐字保留。同步后主规格严格校验 17/17，全库 20/20。`openspec archive restore-focus-after-palette-cancel -y --json` 返回 [归档](../../../openspec/changes/archive/2026-12-29-restore-focus-after-palette-cancel/tasks.md)，`specsUpdated=false`。核对 5 个文件与主规格正文，指定规格 1/1，全库 19/19。应用更新 15/17、文件传输 0/49。

Codex 整轮验收通过。P3 有入选需求，P4 和 P5 有实质交付，连续空轮 0/2。下轮查证 [REQ-010](../BACKLOG.md) 和 [TD-005](../TECH_DEBT.md) 的上游处理边界。
