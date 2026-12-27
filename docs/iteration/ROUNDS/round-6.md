# 第 6 轮过程记录

2026-12-28 07:11（北京时间）起，`auto/round-6`，轮初 `e1e485ca887bf23e1b10a8df3b0eff546e683131`。参数见[状态](../STATE.md)。

## P1 调研

- 核对 `round-5-done`、集成分支、工作树、台账、提交和上轮交付。沿用上轮已验证的同代码、同环境[轮末指标](round-5.md)。
- 分派 Zeno 仅在本轮研究报告中提交一手来源、日期、对照和资料缺口。Codex 核实本地行为。主题为首次收到只读状态后，怎样取得操作所需的最新上下文。

07:12–07:18 · 结果 DONE。复核 [Zeno 的报告](../RESEARCH/round-6.md)、Playwright MCP #1797 及版本对应的 `core.spec.ts`、GitHub MCP Server #191、#3130、#3131 的维护者异议、作者回复和 v2.4.2 的 `repositories.go`。失效页面引用和缺少文件版本的指引都要求重读目标。页面引用、文件版本和执行上下文用途各异。`gh issue list --state open` 及本项目历史 not_ready 检索均为空，实际误用频率未知。

- 两次隔离真实 Electron，临时用户目录、单个共享 PowerShell、托管模式、本机 MCP SDK。`synapse_status` 首次返回 `not_ready` 且无执行上下文。工具描述和响应均先建议执行，Share Text 第一步也如此，第二步才要求观察。两种启动入口省略上下文各返回 `EXECUTION_CONTEXT_REQUIRED`。第二次在本地输入无敏感内容的 echo 后，用旧 ID 收到 `EXECUTION_CONTEXT_STALE`。以上均无审批卡片。随后先观察尾页再用当前 ID 提交 `pwd`，允许一次后退出码为 0，状态转为 ready。撤销后为 expired，八个工具，页面错误 0。
- [早期恢复设计](../../../openspec/changes/archive/2026-08-31-fix-not-ready-share-recovery/design.md)要求跳出 status 轮询。[ADR-0018](../../adr/0018-mcp-execution-context-guard.md)在后，首次也要求观察。[主规格](../../../openspec/specs/mcp-session-sharing/spec.md)同时出现直接执行和先观察。已告知用户两者冲突与实际影响。 Codex 验收通过。
