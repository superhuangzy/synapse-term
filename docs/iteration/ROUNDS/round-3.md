# 第 3 轮过程记录

2026-12-28 05:13（北京时间）起，`auto/round-3`，轮初 `2d261538732f920fdfb5a04cc613c2b51aa1d89b`。参数见[状态](../STATE.md)。

## P1 调研

- 核对 `round-2-done`、集成分支、工作树、台账、提交和上轮交付。沿用上轮已验证的同代码、同环境[轮末指标](round-2.md)。
- 分派 Chandrasekhar 仅在本轮研究报告中提交一手来源、日期、对照和资料缺口。Codex 核实本地行为。主题为重命名后找回共享目标。

05:14–05:17 · `gh issue list --state open` 为空。独立用户目录的 Electron 43.2.0 与生产预览 Chromium 151 均复现。两个「构建日志」使用不同 ID，分别选择共享并关闭信息窗口，第一项改名为「发布日志」。标签和新打开的共享窗口显示新名，进入「设置 → MCP 服务」搜索新名称得到 0 行，两个按钮仍保留同名后缀。行内 ID 均吻合。

再分别以「构建日志」和「发布日志」登记，交换两者名称。按无障碍名称「取消共享 发布日志」并按 Enter，预期撤销第 1 项，实际撤销第 2 项。两端徽标均为第 1 项保留、第 2 项移除（退出 1）。合成会话未连接外部客户端，进程退出后清理。`McpController` 和 Mock 都缓存登记时的名称，真实 `titleOf` 已能按 ID 读取当前摘要。与桌面端重命名广播和设置会话名契约冲突，已说明影响。

05:24 · 结果 DONE。复核 [Chandrasekhar 报告](../RESEARCH/round-3.md)中的 VS Code #192715 与 #194621 实例选择、kitty 0.51.1 的名称和 ID 字段、Zellij #4998 与 0.46.2 旧名复用测试。外部证据各自支持实例引用、按新名显示、按 ID 匹配。报告内复现来自总控隔离测试，已纠正归属。缺少实际发生率与用户原帖直接证明本产品的影响。[历史讨论](https://github.com/superhuangzy/synapse-term/issues/18)已关闭，聚焦审批身份。文档、格式和差异检查退出 0。 Codex 验收通过。

P1 `69b8dd9` 与 `round-3-p1` 已核对。

## P2 收集

05:25 · 结果 DONE。核对 `openspec context`、`list`、`list --specs`，当前仓库 17 个能力，主规格严格通过。两个在途提案处理更新、文件传输与状态，未覆盖清单改名。

- REQ-002 关联 [设置](../../../openspec/specs/settings-workspace/spec.md) 的 MCP Service Configuration Section 和 Identify individual unshare actions，要求名称、登记时间、逐项撤销。[工作区](../../../openspec/specs/desktop-terminal/spec.md)要求允许同名、按 ID 更新摘要。关联 [Sharing](../../../CONTEXT.md) 与 ADR-0014。
- 新需求 0，既有偏差 1 项 FIX-006 转 P5。用户仍可按完整 ID 核对或在标签菜单中操作。历史别名检索见[需求池](../BACKLOG.md)。快捷键复杂度按 TD-001 转 P6。文档、格式和差异检查退出 0。 Codex 验收通过。

P2 `1a6e94d` 与 `round-3-p2` 已核对。

## P3 评审

05:26 · 结果 NO-CANDIDATE。名称可随时重复，重用的旧名会让两个 ID 都命中。历史搜索增加歧义与状态维护，预期收益缺少证据。改为按当前清单辨认、完整 ID 核对，沿用 REQ-001/002，待出现旧名为唯一线索且无可用 ID 的反馈再审。目录线索仍缺摘要支持。给登记时的快照加注能保留历史，但会继续误导逐项撤销。应满足现有契约，保持首次登记时间与 ID，由 P5 回归交换名称的反例。

- 本轮无新增行为、决策依赖或变更。词汇与 ADR 边界已足够。清单和撤销按[首次共享指南](../../getting-started/share-a-session.md)操作，用户步骤相同。维护者按[测试矩阵](../../development/testing.md)补充改名场景。另核对快捷键参考与输入分派测试。文档、格式和差异检查退出 0。 Codex 验收通过。

P3 `f4d5fba` 与 `round-3-p3` 已核对。

## P4 开发

05:26 · 结果 NO-CHANGE。复核 P3 结论与 `git diff --name-only round-2-done...HEAD -- apps packages openspec scripts`，输出为空。未入选新需求，当前两个活动变更另有范围。沿用轮初工程基线，文档、格式和差异检查退出 0。 Codex 验收通过。

P4 `d206592` 与 `round-3-p4` 已核对。

## P5 修复

05:26–05:34 · 结果 DONE。[FIX-006](../P5-3.md) 修复存量 P1，控制器和 Mock 两条路径均先红后绿，Meitner 对基线与修补后分别复核通过。无新增权限、IPC、订阅或外部契约。共享指南的逐项操作仍准确，[矩阵](../../development/testing.md)已补改名和日期核对。自愈 2/15，E2E 初稿在进入设置后才尝试改名，已调回进入设置前，并在旧实现上确认因找不到同名按钮而失败。另 1 次为缺陷修补。

- `pnpm verify`、`pnpm build`、`pnpm test:e2e`、`pnpm docs:check`、`git diff --check` 退出 0，Vitest 808 通过 / 5 条件跳过，浏览器 68 通过 / 3 条件跳过。既有 canvas、AttachConsole 与体积提示。57 个 Renderer 文件，复杂度最大 83，315/8951 行重复。构建 main/preload/renderer 为 309/45/2050 ms，JS 727259 B、CSS 541509 B。生产首屏 1376、128、72、72、68 ms，中位 72 ms。 Codex 验收通过。

P5 `a75bc85` 与 `round-3-p5` 已核对。

## P6 重构

05:35 起 · 结果 DONE。第 3 轮触发周期评审。检查依赖、契约与测试后，选择 [TD-001](../TECH_DEBT.md) 中的单一热键入口。更新设置组件复杂度 55，本轮没有同源缺陷；合并命令面板的相邻项计算会改变无当前项时的回绕规则，均暂缓。回滚点 `a75bc85`。

- 先加护栏，14 条键盘测试在旧版和新版均通过。保留窗口单一 capture 监听器与清理函数，覆盖层、输入法、可编辑控件优先。平台预设在 effect 内解析，方向与简单命令查表。Ctrl+Tab 在平台修饰键检查前处理，Shift 加号和没有对应标签的数字继续拦截。检查[快捷键参考](../../reference/shortcuts.md)、[工作区规格](../../../openspec/specs/desktop-terminal/spec.md)和 App 调用，现行行为一致。
- Codex 在 Node 24 内存中加载原 hook 和工作树。4 组平台/预设 × 14 种视图、弹层、忙碌与会话状态 × 27 个按键 × 32 组修饰和重复位 × 6 种焦点、组合与默认事件状态，共 290304 组。比较阻止默认、停止传播、回调参数、归焦和清理。5096 次消费、285208 次透传，逐组相同。Gauss 独立差分 503808 组，无差异。真实 Electron 的交换名撤销、Ctrl+Tab 前后切换、空槽数字、ID 筛选、搜索与 Escape、拆分与方向焦点全部通过，页面错误 0。
- 单函数复杂度 83 → 40、24，Renderer 最大 55，重复覆盖 315/8942。`pnpm verify` 退出 0（809 通过 / 5 条件跳过），`pnpm build` 退出 0，`pnpm test:e2e` 退出 0（68 通过 / 3 条件跳过），主规格严格校验 17/17。文档、格式、Lint、类型和差异检查退出 0。 `pnpm test:coverage` 退出 0，809 通过，键盘 hook 行覆盖 100%。 Codex 验收通过。
