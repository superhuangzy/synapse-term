# 第 3 轮调研 · 改名后找回同一个 Session

**本地复现（[Codex 实测](../ROUNDS/round-3.md)，2026-12-28）**：两个已共享的 Session 交换名称后，按新名撤销 Sharing，实际撤销了另一项。以下公开资料同日查阅。

## 用户原帖与修复记录

- **VS Code 1.82.0，2023-09-10**。PraneshBalasubramaniam 在 `term` 列表点第 2 行改名，结果第 3 行变了。次日维护者仅复现删除失效，作者补图说明。10 月 23 日合入的修复让改名优先使用传入实例。[原帖 #192715](https://github.com/microsoft/vscode/issues/192715) · [维护者回复](https://github.com/microsoft/vscode/issues/192715#issuecomment-1714192413) · [作者复现](https://github.com/microsoft/vscode/issues/192715#issuecomment-1714309080) · [修复 #194621](https://github.com/microsoft/vscode/pull/194621/files)
- **kitty，版本未报，2022-02-14**。gsx64 报告手动改名后，切换器仍显示默认标题。当天合入的补丁把 `tab.title` 改为 `tab.name or tab.title`。此例能确认列表读错字段。[原帖 #4708](https://github.com/kovidgoyal/kitty/pull/4708) · [单行修复](https://github.com/kovidgoyal/kitty/commit/d24248e93b7f321bc7a3f06e9e7f7c176a80099c)
- **Zellij 0.44.0，Windows，2026-04-03**。ihopenot 改名后仍见会话存活，按新名接回却挂起。10 月 17 日合入的修复用稳定 ID 定位管道。[原帖 #4998](https://github.com/zellij-org/zellij/issues/4998) · [合入方案](https://github.com/zellij-org/zellij/pull/5513)

## 发布版事实

- **VS Code 1.151.1**。窗口支持终端进程或已创建终端时，执行 `Switch Active Terminal`，点目标行 `Rename Terminal`，输入非空名称并回车。重开后按新名模糊搜索，核对编号再回车。改名、激活、关闭都使用该行的终端实例。无匹配仍有新建动作，可改搜或按 Esc 退出。[发布，2026-12-19](https://github.com/microsoft/vscode/releases/tag/1.151.1) · [入口条件](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminalContrib/quickAccess/browser/terminal.quickAccess.contribution.ts#L35-L40) · [提交](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/browser/terminalActions.ts#L1984-L2001) · [分组和新建](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminalContrib/quickAccess/browser/terminalQuickAccess.ts#L39-L85) · [匹配与操作](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminalContrib/quickAccess/browser/terminalQuickAccess.ts#L87-L142) · [按键](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/platform/quickinput/browser/quickInputActions.ts#L212-L263)
- **kitty 0.51.1**。聚焦目标标签，默认按 `Ctrl+Shift+Alt+T` 改名，清空提交恢复默认名。给 `select_tab` 绑定快捷键，从同一窗口另一标签打开，认准新名后输入提示码，Esc 取消。列表生成时保存标签 ID，确认时按 ID 查找。多窗格只能定位到标签。两款产品上述本机操作均未列额外授权。[发布，2026-11-23](https://github.com/kovidgoyal/kitty/releases/tag/v0.51.1) · [默认修饰键](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/options/definition.py#L3779-L3780) · [改名键](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/options/definition.py#L4414-L4422) · [改名与重置](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/boss.py#L2941-L2971) · [绑定说明](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/options/definition.py#L2294-L2297) · [生成清单](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/boss.py#L4030-L4056) · [标题与 ID](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/boss.py#L4084-L4103) · [按键](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kittens/hints/main.go#L281-L348)
- **Zellij 0.46.2**。默认单屏管理器收到更新会重新筛选，按原名称恢复高亮。Unix 集成测试另覆盖旧名被其他会话占用后，原窗格凭 ID 仍能找到改名后的会话。测试范围是窗格归属解析。[发布，2026-12-23](https://github.com/zellij-org/zellij/releases/tag/v0.46.2) · [更新事件](https://github.com/zellij-org/zellij/blob/v0.46.2/default-plugins/session-manager/src/main.rs#L590-L605) · [恢复选择](https://github.com/zellij-org/zellij/blob/v0.46.2/default-plugins/session-manager/src/single_screen.rs#L137-L192) · [旧名复用](https://github.com/zellij-org/zellij/blob/v0.46.2/zellij-integration-tests/tests/session_rename.rs#L227-L291)

## 对 Synapse Term 的推断与缺口

交换名称后，旧名仍在列表里，按旧名恢复选择可能指向另一项。可对照已打开与重开的清单，按 Session ID 核对新名、选中项和实际撤销对象是否一致。[Session 与 Sharing](../../../CONTEXT.md)

未找到其他产品交换名称后误撤销 Sharing 的公开原帖。未实测对照产品，外部资料无法确定本地故障发生在列表刷新、选择保留还是提交操作时。
