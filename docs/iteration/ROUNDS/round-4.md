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
