# 第 4 轮过程记录

2026-12-28 05:47（北京时间）起，`auto/round-4`，轮初 `ff25e0ff5e4a282f7ce23aa1a67cc86d41113c3d`。参数见[状态](../STATE.md)。

## P1 调研

- 核对 `round-3-done`、集成分支、工作树、台账、提交和上轮交付。沿用上轮已验证的同代码、同环境[轮末指标](round-3.md)。
- 分派 Schrodinger 仅在本轮研究报告中提交一手来源、日期、对照和资料缺口。Codex 核实本地行为。主题为取消快速切换后恢复原任务。

05:47–05:54 · 结果 DONE。核验[调研原帖与源码](../RESEARCH/round-4.md)。WezTerm 按标签覆盖层、窗格覆盖层、窗格的优先级接收输入，tmux 的窗口树退出后恢复先前模式。WezTerm #6534 报告指针使高亮跳转，未报告取消后丢失搜索。项目当前开放 Issue 为空。

- 隔离 Electron 新建两个同名 Session，Ctrl+F 输入查询，Ctrl+Shift+O 打开列表并按下。分别用 Escape 和再次按快捷键取消，活动 ID 未变，焦点按[快捷键参考](../../reference/shortcuts.md)回活动标签，Ctrl+F 可接续查询。无匹配 Enter 仍留在列表，取消后按 Enter 返回原终端。无标签时 Escape 归焦「全部会话」。页面错误 0。
- 420×640、20 个 Session 的生产 Mock 重复上述有标签场景。搜索三处命中，移到第 2 处后浏览末项再取消，Ctrl+F 仍为 2/3，Enter 到 3/3。鼠标悬停其他行不抢键盘候选。取消后打字未写入 PTY，控制台错误 0。临时探针在 try 内使用静态 import 导致语法错误，改用动态导入后通过，计 1 次。 Codex 验收通过。

P1 `26b5753` 与 `round-4-p1` 已核对。

## P2 收集

05:55 · 结果 DONE。合并 [REQ-001](../BACKLOG.md) 补证 1 项，新增需求 0。对照 `openspec context/list/list --specs`、[主规格](../../../openspec/specs/desktop-terminal/spec.md)的终端搜索、键盘选择和输入法场景，更新和文件传输两项在途变更均未涉及。焦点、查询保留和指针干扰交 P5 回归。 Codex 验收通过。

P2 `51a30f1` 与 `round-4-p2` 已核对。

## P3 评审

05:55 · 结果 NO-CANDIDATE。直接恢复上个输入框可省一次 Ctrl+F，但从 Shell 发起时自动恢复会改变后续按键去向，且[参考](../../reference/shortcuts.md)和[两平台测试](../../../apps/desktop/src/renderer/workspace/workspace-keyboard.test.tsx)均明确返回活动标签。无误选或无法返回的项目复现。保留 Enter 回终端、Ctrl+F 回搜索的明确选择。旧名、目录检索和即时预览无新增依据。单一上下文与 ADR 边界无变化，17 项主规格严格通过，无新变更或决策依赖。 Codex 验收通过。

P3 `3685490` 与 `round-4-p3` 已核对。

## P4 开发

结果 NO-CHANGE。核对本轮对 `round-3-done` 的差异，应用、依赖、工具、规格均相同。无本轮待执行任务。[终端指南](../../guides/terminal-workspace.md)与快捷键参考符合实测。引用[上一轮最终工程结果](round-3.md)，本轮格式、文档链接和差异检查退出 0。 Codex 验收通过。

P4 `5958c56` 与 `round-4-p4` 已核对。

## P5 修复

05:59–06:17 · 结果 DONE。Nash 与 Codex 分别复现和复核 [FIX-007、FIX-008](../P5-4.md)。两个 P1，均来自界面接收的按键在焦点变化后继续重复。旧版单测丢失查询、E2E 多出 1 个 CR；修补后均转绿，误报 0。单次和直接在终端按住的输入正常。[测试指南](../../development/testing.md)补回归矩阵，沿用现有按键契约与受限 API。无新术语或 ADR。

- `pnpm verify` 退出 0，810 通过、5 条件跳过。`pnpm test:e2e` 退出 0，69 通过、3 条件跳过。另用隔离 Electron 的两个 Node PTY 逐字节验证。`pnpm test:coverage`、`pnpm build`、`openspec validate --specs --strict --no-interactive`、差异检查退出 0。既有大包、Canvas 和 AttachConsole 提示同基线。
- 两次修补各一次成功，另有补丁上下文顺序错误与真实 PTY 探针误以为直接建第二个 Session 会激活。调整补丁顺序、改为主动点击标签后分别通过。包含 P1 探针共计 5/15，预期红灯不计。 Codex 验收通过。

P5 `2c94a81` 与 `round-4-p5` 已核对。

## P6 重构

06:18 · 结果 NO-CHANGE。两项同根因，且[TD-001](../TECH_DEBT.md) 中的处理函数复杂度由 40 增至 48，触发评估。P5 已在原捕获点共用一处重复按键判断。拆到各入口会复制状态，另建监听器还需协调 effect 生命周期。保持现有 1 个监听器与一个 ref。Renderer 最高复杂度仍为 55，重复覆盖行 315，未引入新类型、依赖、配置或废弃入口。对照 P5 仅有记录变动，沿用其全部工程结果。 Codex 验收通过。
