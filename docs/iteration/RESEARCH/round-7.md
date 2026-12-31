# 第 7 轮调研 · 关闭活动 Session 后，哪个窗格接收下一次输入

## 产品事实（2026-12-28 查阅，发布日期与原帖日期按 UTC）

以下均从同一标签或窗口内的普通平铺分屏开始，关闭一个活动窗格后至少还有一个可用终端。

**tmux 3.8a**（[2026-12-09 发布](https://github.com/tmux/tmux/releases/tag/3.8a)）

- 默认按 `Ctrl+B` 再按 `q` 查看窗格编号。按前缀再按 `x`，状态行显示带当前编号的 `kill-pane …? (y/n)`。小写 `y` 执行，`n` 取消。直接运行 `kill-pane` 跳过这次确认。[前缀](https://github.com/tmux/tmux/blob/3.8a/tmux.1#L264-L269) · [编号与关闭](https://github.com/tmux/tmux/blob/3.8a/key-bindings.c#L437-L444) · [提示](https://github.com/tmux/tmux/blob/3.8a/cmd-confirm-before.c#L100-L113) · [按键判定](https://github.com/tmux/tmux/blob/3.8a/cmd-confirm-before.c#L133-L155) · [直接执行](https://github.com/tmux/tmux/blob/3.8a/cmd-kill-pane.c#L64-L69)
- 同层优先由后一个平铺邻居接收空位和分隔线，没有后邻再找前邻。只剩一个子项时去掉父节点。焦点优先回到最近用过的剩余窗格，历史为空时先试列表中的前一项，再试后一项。要换目标可按前缀再按方向键。[关闭顺序](https://github.com/tmux/tmux/blob/3.8a/server-fn.c#L221-L235) · [邻居](https://github.com/tmux/tmux/blob/3.8a/layout.c#L650-L689) · [补位](https://github.com/tmux/tmux/blob/3.8a/layout.c#L715-L748) · [活动历史](https://github.com/tmux/tmux/blob/3.8a/window.c#L755-L770) · [焦点](https://github.com/tmux/tmux/blob/3.8a/window.c#L1198-L1219) · [方向键](https://github.com/tmux/tmux/blob/3.8a/key-bindings.c#L450-L453)

**Windows Terminal v1.25.3551.0**（[2026-12-22 发布](https://github.com/microsoft/terminal/releases/tag/v1.25.3551.0)）

- 默认 `Ctrl+Shift+W` 关闭焦点所在窗格。只剩一个窗格时该键关闭标签，最后一个标签关闭时窗口也关闭。若同一分割下的另一侧是单个终端，它接管父区域并获得焦点。若另一侧仍有分屏，父区域接管其行列和子项，沿第一子项递归聚焦到首个叶子。可用 `Alt+方向键` 改选。[关闭和切换](https://learn.microsoft.com/en-us/windows/terminal/panes) · [单窗格](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/Pane.cpp#L1436-L1485) · [保留分割](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/Pane.cpp#L1498-L1536) · [迁移](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/Pane.cpp#L1550-L1559) · [递归](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/Pane.cpp#L1265-L1291)
- `restoreLastClosed` 从最近关闭记录中取出一组动作，逐项执行后移除该记录。仅凭这条路径，无法确认哪些关闭方式会入栈、原进程能否继续或原焦点能否复原。[关闭与重开](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/AppActionHandlers.cpp#L96-L115)

**WezTerm 20240203-110809-5046fc22**（[2024-02-03 发布](https://github.com/wezterm/wezterm/releases/tag/20240203-110809-5046fc22)）

- 官方示例把 `Cmd+W` 绑定到 `CloseCurrentPane { confirm = true }`。程序取活动窗格 ID，在目标窗格上覆盖确认提示。若检测到的进程名全部命中免确认列表（默认含 `bash`、`pwsh.exe` 等），或设为 `confirm = false`，则直接关闭。关闭会结束对应 PTY 和关联进程。[配置示例与后果](https://github.com/wezterm/wezterm/blob/20240203-110809-5046fc22/docs/config/lua/keyassignment/CloseCurrentPane.md#L3-L25) · [目标与判断](https://github.com/wezterm/wezterm/blob/20240203-110809-5046fc22/wezterm-gui/src/termwindow/mod.rs#L3063-L3085) · [免确认列表](https://github.com/wezterm/wezterm/blob/20240203-110809-5046fc22/docs/config/lua/config/skip_close_confirmation_for_processes_named.md#L9-L32)
- 移除一个叶子后，余下的窗格或子树按原父区域尺寸重排。只关闭活动项时，按树遍历顺序将活动索引减一，下限为零。关闭首项就选新的首项。此处核实到活动索引，确认层退出后首个按键的实际投递仍待实测。[合并与尺寸](https://github.com/wezterm/wezterm/blob/20240203-110809-5046fc22/mux/src/tab.rs#L1631-L1672) · [遍历与索引](https://github.com/wezterm/wezterm/blob/20240203-110809-5046fc22/mux/src/tab.rs#L1678-L1697)

**Zellij v0.46.2**（[2026-12-23 发布](https://github.com/zellij-org/zellij/releases/tag/v0.46.2)）

- 默认 `Ctrl+P` 进入窗格模式，方向键定位，按 `Esc` 可直接回正常模式。按 `x` 则执行 `CloseFocus` 并回正常模式，绑定中没有确认步骤。若浮动窗格可见且有活动项，优先关闭该项。[默认修饰键](https://github.com/zellij-org/zellij/blob/v0.46.2/zellij-utils/assets/config/default.kdl#L12) · [进入与退出](https://github.com/zellij-org/zellij/blob/v0.46.2/zellij-utils/assets/keybinds/default.kdl#L243-L248) · [定位与关闭](https://github.com/zellij-org/zellij/blob/v0.46.2/zellij-utils/assets/keybinds/default.kdl#L32-L46) · [目标与关闭请求](https://github.com/zellij-org/zellij/blob/v0.46.2/zellij-server/src/tab/mod.rs#L7547-L7574)
- 普通平铺窗格腾出的空间由可扩展的邻居吸收。查找出错时尝试整体重排。补位成功后，从可选、未隐藏的剩余窗格中按最近活动时间选取焦点，只迁移原先聚焦到关闭项的客户端。默认开启的 `auto_layout` 还可能再次套用布局，最终位置取决于布局状态。[补位与异常](https://github.com/zellij-org/zellij/blob/v0.46.2/zellij-server/src/panes/tiled_panes/tiled_pane_grid.rs#L1355-L1381) · [移除](https://github.com/zellij-org/zellij/blob/v0.46.2/zellij-server/src/panes/tiled_panes/mod.rs#L2821-L2838) · [焦点候选](https://github.com/zellij-org/zellij/blob/v0.46.2/zellij-server/src/panes/tiled_panes/mod.rs#L2752-L2791) · [默认布局](https://github.com/zellij-org/zellij/blob/v0.46.2/zellij-utils/assets/config/default.kdl#L256-L261) · [再次排布](https://github.com/zellij-org/zellij/blob/v0.46.2/zellij-server/src/tab/mod.rs#L7337-L7350)

**VS Code 1.151.1 集成终端**（[2026-12-19 发布](https://github.com/microsoft/vscode/releases/tag/1.151.1)）

- 在终端面板运行 `Terminal: Kill the Active Terminal Instance`。`terminal.integrated.confirmOnKill` 默认为 `editor`，面板内默认直接结束。改成 `panel` 或 `always` 且检测到子进程时，询问是否结束活动终端，提示中没有实例名。选 `Terminate` 继续，取消则保留实例。Git Bash 等环境可能漏检子进程。[命令](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/browser/terminalActions.ts#L1467-L1482) · [默认值和限制](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/common/terminalConfiguration.ts#L414-L425) · [取消](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/browser/terminalService.ts#L442-L455) · [提示](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/browser/terminalService.ts#L956-L969)
- 同组还有终端时，下一项前移并获得键盘焦点。关闭末项则聚焦新的末项。剩余可伸缩窗格在尺寸限制内重新均分。焦点在分屏终端内时，Windows/Linux 用 `Alt+←/→`、macOS 用 `⌥⌘+←/→` 在组内切换。[选择与聚焦](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/browser/terminalGroup.ts#L378-L405) · [移除分屏](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/browser/terminalGroup.ts#L155-L159) · [重排](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/base/browser/ui/splitview/splitview.ts#L715-L719) · [尺寸约束](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/base/browser/ui/splitview/splitview.ts#L1097-L1118) · [组内切换](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/browser/terminalActions.ts#L696-L730)

## 用户原帖与分歧

- **Windows Terminal 1.25.3131.0，2026-11-28**。timparr 报告上中下三个窗格中，在底部输入 `exit` 后，中间大窗格无法再次水平拆分。垂直拆分仍可用，等待、缩放、换标签均无效，合到单窗格后恢复。作者推测旧分割比例残留。1.25.3551.0 对应分支可见子项和行列迁移，未见同步复制 `_desiredSplitPosition`。新版能否复现仍待验证。[原帖 #20988](https://github.com/microsoft/terminal/issues/20988) · [版本源码](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/Pane.cpp#L1495-L1536)
- **Zellij，2023-06-06，版本未披露**。csmoe 希望关闭前像 tmux 一样询问。项目成员 jaeheonji 回复相关工作当时搁置。作者 6 月 9 日关闭议题，v0.46.2 默认按键仍直接调用关闭动作。[原帖与回复 #2507](https://github.com/zellij-org/zellij/issues/2507) · [默认绑定](https://github.com/zellij-org/zellij/blob/v0.46.2/zellij-utils/assets/keybinds/default.kdl#L46)
- **Zellij，2026-07-07，版本未披露**。sumanthratna 希望在运行中的会话里撤销误关，提议恢复布局和滚屏，命令等用户按 Enter 后才运行。贡献者 Zykino 建议让插件接管关闭键。讨论未提供内建撤销的交付版本。[原帖与讨论 #5340](https://github.com/zellij-org/zellij/issues/5340)

**推断与缺口**。假设 A、B、C 同层从左到右排列，刚从 A 切到 B，随后关闭 B。按上述实现，tmux 中 C 扩大而 A 接收输入，VS Code 同组中 C 接收输入，A、C 重新分配空间。此例为源码推演。五款产品均未实测关闭后第一个按键的投递，误关后原 PTY 能否继续也缺少运行验证。[tmux 补位](https://github.com/tmux/tmux/blob/3.8a/layout.c#L667-L688) · [tmux 焦点](https://github.com/tmux/tmux/blob/3.8a/window.c#L1198-L1219) · [VS Code 焦点](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/browser/terminalGroup.ts#L384-L398) · [VS Code 均分](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/base/browser/ui/splitview/splitview.ts#L1097-L1118)
