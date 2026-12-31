# 技术债

## TD-001 · 工作区键盘路由

[工作区快捷键](../../apps/desktop/src/renderer/workspace/use-workspace-shortcuts.ts)的事件处理复杂度为 83，包含窗口级分派、焦点和输入法优先级。拆分前须证明分派顺序等价。第 1 轮用[基线指标](ROUNDS/round-1.md)跟踪，出现同源回归或到第 3 轮评估。

## TD-002 · 主规格严格校验警告

第 1 轮 `openspec validate --specs --strict --no-interactive --json` 退出 1。[mcp-access](../../openspec/specs/mcp-access/spec.md) 有 7 条、[mcp-session-sharing](../../openspec/specs/mcp-session-sharing/spec.md) 有 3 条，均为用途占位和长段落警告。两份文件与轮初相同。普通校验 17/17，本轮修改的 desktop-terminal 严格校验通过。P5 核实占位文案，P6 评估能否等价整理场景。

第 2 轮已处理。P5 清除两处用途占位并核对条款。P6 将 8 段超过 500 字符的正文按原要求拆为可核对的场景，保留两个文件的 37 个要求标题、原 141 个场景和条款。`openspec validate --specs --strict --no-interactive --json` 从 15/17 升至 17/17。[过程与回滚点](ROUNDS/round-2.md)可查。在途文件传输变更将来同步同名要求时需按届时版本再验证。

## TD-001 · 第 3 轮处理结果

[键盘抢占顺序](../../openspec/specs/desktop-terminal/spec.md)由原 hook 统一处理。覆盖层和可编辑控件优先，剩余按键交给工作区分派。保留 macOS 的 Ctrl+Tab、非 macOS 的 Ctrl+D、输入法和分屏预设。方向键查表，简单命令共用消费入口。最大单函数复杂度 83 → 40，工作区内层 24。原实现和现实现对照 290304 种输入，5096 次消费结果一致。[回归用例](../../apps/desktop/src/renderer/workspace/workspace-keyboard.test.tsx) · [验收与回滚](ROUNDS/round-3.md)

第 4 轮 [FIX-007、FIX-008](P5-4.md) 源于跨焦点的自动重复。原 hook 统一阻止重复 ESC 和 CR 进入终端。该处理函数复杂度 40 → 48，仍低于最初的 83。若后续出现其他同源按键再评估分派边界。

第 7 轮 [FIX-009](P5-7.md) 将原捕获点的 Enter 处理覆盖到拆分、收起与关闭按钮。事件捕获函数复杂度 48 → 47，工作区内层保持 24。P6 核对按钮切焦与弹层优先级，现有单点判断可覆盖三条回归，继续沿用原分派。[过程与指标](ROUNDS/round-7.md)

## TD-002 · 跨增量复验

第 5 轮全库严格验证定位到两份在途增量。[文件传输](../../openspec/changes/add-terminal-file-transfer-and-status/specs/mcp-session-sharing/spec.md)按原有约定恢复第 2 轮拆出的六项场景和完整脱敏范围，保留协议失同步与重新获取执行上下文的草案要求。复验可见[过程记录](ROUNDS/round-5.md)。`not_ready` 的现行恢复步骤需在第 6 轮核实。

[应用更新草案](../../openspec/changes/add-github-app-updates/specs/desktop-runtime-assurance/spec.md)单独列出受限更新 API 的场景。两份在途增量均通过严格校验，原任务 0/49、15/17。第 5 轮归档前主规格与活动变更合计 20/20 通过。

## TD-003 · 终端焦点与查找的测试分派

第 8 轮已处理。工作区仅对新命令执行一次聚焦或翻页，App 测试桩从窗格参数读取上次命令，切换 Session 后仍显示旧翻页。删除这条额外路径，让测试桩与 xterm 共用工作区分派。[切换断言](../../apps/desktop/src/renderer/app.test.tsx) · [真实 xterm 对照](../../apps/desktop/e2e/terminal-continuity.spec.ts) · [前后指标与回退点](ROUNDS/round-8.md)

## TD-004 · 命令面板打开时的重复聚焦

第 9 轮已处理。搜索框已有 `autoFocus`，挂载后的 effect 再次向同一元素请求焦点。删除重复请求和专用 ref，生产版每次打开调用 2 → 1 次，开发 StrictMode 3 → 1 次，两者焦点事件仍各一次。[面板](../../apps/desktop/src/renderer/workspace/command-palette.tsx) · [组件断言](../../apps/desktop/src/renderer/workspace/command-palette.test.tsx) · [15 组对照与回退点](ROUNDS/round-9.md)

## TD-005 · Windows 终端退出后仍占用控制台宿主

第 10 轮在 Node 24 裸进程与 Windows Electron 复现。PowerShell 在有输出后执行 `exit 7` 或首段输出前被关闭时，Shell 已结束，但 Electron Main 直系子进程仍多一个 `conhost.exe`，等待 5.1 秒后仍可见。普通有输出关闭的宿主数回到原值，活动管道计数仍增加。旧版和 [FIX-019](P5-10.md) 后各一次自然退出加三次早关均残留四个宿主，退出应用后清零。[PTY 适配](../../packages/terminal-service/src/shell/pty-adapter.ts) · [依赖的终止路径](https://github.com/microsoft/node-pty/blob/v1.1.0/src/windowsPtyAgent.ts#L151-L181)

长期运行时可能累积本地资源。检查上游受支持的关闭接口及已发布版本，分别验证自然退出、静默进程、早关和普通关闭。处理前需要证明输出排空、进程树终止、重复关闭和迟到退出安全，避免依赖私有字段或对退出后可能重用的 PID 再次发送终止。POSIX 的 2 秒强制终止晚于 1 秒确认上限，需在对应系统用忽略 SIGTERM 的进程单独核对。

第 11 轮查证稳定版仍为 1.1.0。原生退出监听与关闭路径分离，上游 #965 对应的 #990 和 #991 仍在审，另有不同条件下的管道与工作线程问题。待支持的版本提供可靠清理后，沿用第 10 轮正反对照验收。[上游证据](RESEARCH/round-11.md)

第 11 轮 P6 沿用该恢复条件。退出码显示和重命名归焦已通过当前 Windows 验收，资源清理仍按独立风险跟踪。[最终指标与验证缺口](ROUNDS/round-11.md)

第 12 轮在 Linux Electron 中验证 POSIX 期限差异。忽略 SIGHUP 和 SIGTERM 的真实 Node PTY 在约一秒时报关闭超时，随后按原两秒策略退出，重试可清除条目，最终无残留。保持可恢复的 P2 候选，留第 14 轮协调等待反馈与终止期限。该结果不覆盖 Windows 宿主残留。[复核证据](P5-12.md)

## TD-006 · Session 列表共同展示

第 12 轮独立规范审查发现总览和快速列表重复状态圆点、名称、类型、新输出、Sharing、ID 后缀和状态文字。P6 已抽取无状态、无事件的 `SessionListItemContent`，保留快速列表装饰图标与总览纯文字差别。选择、候选、可访问名称、菜单及关闭继续由原组件负责。

两项公开组件护栏在重构前后均通过，共 26 项。完整工程、浏览器集合和 Linux Electron 双 PTY 验证通过。jscpd 同口径重复率 0.90 → 0.78%，重复行 114 → 99，最高复杂度保持 55。收益为共同呈现集中维护，不声称性能改善。[方案、指标与回滚点](ROUNDS/round-12.md#p6-实施与验收)

## 第 13 轮复核

P5 的确认范围偏差触发 P6。批量提交方法 3 → 1，清单展示与提交取同一份确认数据，最高复杂度 55，重复行 99，比例 0.78% → 0.76%。未新增底层接口。首屏中位数变化留待交替测量。[方案、证据与回滚点](ROUNDS/round-13.md#p6-实施与验收)

## 第 14 轮复核

软件更新区集中计算可用动作，组件复杂度 56 → 35，Renderer 最大值 51。重复行仍为 99 行。设置开关共用样式，保留各自的标签、说明和可用条件。第 13、14 轮生产版本交替测得 FCP 中位数 156、154 ms，未重现分批测量的差距。[指标、等价性验证与回滚点](ROUNDS/round-14.md#p6-实施与验收)
