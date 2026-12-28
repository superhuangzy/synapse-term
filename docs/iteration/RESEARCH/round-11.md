# 第 11 轮调研 · 从同名终端中找出非零退出的一项

2026-12-29。用户运行多个同名 Shell，想核对哪个退出了、是否成功启动过、还能查看什么，然后只重新启动目标。三款应用都能在本机终端展示进程结束状态，以下操作均按原用户权限进行。CodeBuddy 独立查找公开来源，Codex 对照版本代码、原帖和本地实测。

## 同一任务

- Windows Terminal 1.25.3551.0（2026-12-22）。启动时报错走单独的错误提示。进入退出路径后，状态按关闭或失败区分，窗格显示十进制与十六进制退出码。保留的窗格可按 Ctrl+D 关闭，Enter 请求重新启动。关闭策略会影响能否查看。[版本](https://github.com/microsoft/terminal/releases/tag/v1.25.3551.0) · [两种提示](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalConnection/ConptyConnection.cpp#L479-L551) · [按键](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalControl/ControlCore.cpp#L519-L542) · [关闭策略](https://learn.microsoft.com/en-us/windows/terminal/customize-settings/profile-advanced)
- VS Code 1.151.1（2026-12-19）。集成终端按启动阶段和实际错误区分创建失败与运行后退出。零退出不生成错误消息，非零带退出码。命令面板中 Relaunch Active Terminal 作用于当前实例，等待退出设置和进程状态影响查看机会。[版本](https://github.com/microsoft/vscode/releases/tag/1.151.1) · [状态判别](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/browser/terminalInstance.ts#L2923-L2988) · [等待退出](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/browser/terminalInstance.ts#L1775-L1799) · [重新启动](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/terminal/browser/terminalActions.ts#L1288-L1292)
- WezTerm 的 Hold 配置允许留在原窗格，按窗格或标签关闭。文档较早的范例使用 CloseOnCleanExit，页尾明确自 20220624 起默认 Close。自 20230712 起可选择精简或详细退出信息。Unix Shell 执行 `false` 后无参数退出，可能带出上一命令的非零状态。单看数值无法推出谁结束了终端。所查页面没有说明启动失败的提示。[退出策略](https://wezterm.org/config/lua/config/exit_behavior.html) · [消息](https://wezterm.org/config/lua/config/exit_behavior_messaging.html)

## 一手反馈与分歧

- 2022-09-07，VS Code 1.71 用户在命令返回非零后按 Ctrl+D，见到启动失败提示，怀疑自己关错了终端。2024-07-27 另一用户希望减少干扰，维护者 09-18 指出创建失败仍需明确说明。两帖都指向提示应与实际阶段一致。[原帖](https://github.com/microsoft/vscode/issues/160325) · [后续讨论](https://github.com/microsoft/vscode/issues/224103#issuecomment-2358646199)
- 2023-12-28，Windows Terminal 1.18.3181.0 用户保留窗格再按 Enter，目录回到默认值。2025-02-10，1.23.10353.0 用户多次重启输出大量行的程序，偶尔缺尾行，尝试用批处理循环作对照。这里只能据此确定要分别检查输出留存和新进程身份。[目录](https://github.com/microsoft/terminal/issues/16501) · [尾行](https://github.com/microsoft/terminal/issues/18552)
- 本项目 2026-10-18 导航决议要求 PTY 自行退出后保留可选项、可读输出和真实状态。远端任务与单条命令的结果须另行核实。现行规格一处只列 `exited/interrupted`，另一处允许查看 `failed`，同时要求失败使用红色。[决议](https://github.com/superhuangzy/synapse-term/issues/17#issuecomment-6245172337) · [桌面规格](../../../openspec/specs/desktop-terminal/spec.md)

## 本项目证据与推断

Windows 上隔离启动 Electron，三个同名 PowerShell 先分别确认提示符与输出。第一组用 `exit 0`、`exit 7` 和运行中对照，第二组改成 `exit 23`、`exit 7` 和运行中。另用不存在的 Shell 验证创建请求被拒绝。两组均在本窗口与关窗后重新唤起验证。[复现记录](../ROUNDS/round-11.md)

- 零退出显示「终端已退出」，非零全部显示「终端启动失败」。第二组搜「已退出」「退出码 7」「退出码 23」各零项，搜 `FAILED` 得两项。可凭 ID 找回目标，但只知道退出码的用户无法辨认。重开窗口后仍保留两个相同状态，输出随窗口释放。重新启动只替换目标 ID。
- [Actor](../../../packages/terminal-service/src/session/session-actor.ts) 收到退出事件后按零或非零转换状态。[运行时](../../../packages/session-runtime/src/session-runtime.ts) 摘要丢失具体数值，[界面](../../../apps/desktop/src/renderer/session-status.ts) 再对所有 `failed` 断言启动失败。创建请求失败时没有新增 Session。重开窗口可以排除为误报的必要条件。
- 推断可用现有状态文字及其检索路径呈现本地退出码。信号终止可能带占位零值，应避免误导。尚无项目用户频次、macOS 实机或读屏硬件数据。目录恢复、自动重启、回放和按单条命令筛选均缺少本项目证据。[需求池](../BACKLOG.md)

## 另查 Windows 宿主残留

2026-12-29，npm 的 node-pty 稳定版为 1.1.0。上游 2026-09-08 报告自然退出后伪控制台未关闭，另有 08-07 的管道和 12-03 的工作线程报告，后者使用 beta.15 的 DLL 路径。三者有不同触发条件，核查时 #990、#991、#1034 均未合入。需分别验证本地各路径，不能由退出码推断资源释放。[TD-005](../TECH_DEBT.md) · [宿主](https://github.com/microsoft/node-pty/issues/965) · [管道](https://github.com/microsoft/node-pty/issues/947) · [工作线程](https://github.com/microsoft/node-pty/issues/1025) · [990](https://github.com/microsoft/node-pty/pull/990) · [991](https://github.com/microsoft/node-pty/pull/991) · [1034](https://github.com/microsoft/node-pty/pull/1034)
