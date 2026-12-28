# 排查常见问题

先确认应用和 Session 的当前事实，再决定是否重试。对于外部事务，`unknown` 和写入不确定态都不应自动重放。

| 现象 | 处理 |
| --- | --- |
| Renderer 白屏 | 打开 DevTools Console；确认 `pnpm build` 产物存在，或 `SYNAPSE_TERM_RENDERER_URL` 指向可访问的开发服务器。若显示“界面出现异常”，点击“重新加载”重建界面；Session 与 PTY 仍在 Main 运行，重新加载只会重新订阅输出。 |
| 没有可选 Shell | 确认 Shell 已安装且可执行，在新建窗口点击「重新检测」。若修改了系统 `PATH`，可能需要退出并重新启动应用。退出前先处理仍在运行的任务。 |
| 无法拆分窗格 | 放大窗口或调整分隔条，确认源 Session 使用的 Shell 仍可用。若要查看已运行的终端，可用[并排显示](terminal-workspace.md#同时查看两个终端)。 |
| Session 创建失败 | 根据创建错误检查本地 Shell 和起始目录，再尝试创建。 |
| 终端显示退出码 | 这是本地 PTY 返回的数值。请在关窗前查看最后输出，另行核对远端任务的结果。窗口重开后，如果原项还在，可[按退出码查找](terminal-workspace.md#找到已有-session)。 |
| PTY 意外退出或会话数已达上限 | 在「全部会话」中选中已退出项。选择「重新启动」可在原位替换它。如需继续与外部客户端协作，请重新共享。如果所有项都在运行，请先确认可以安全关闭哪一个。 |
| 关闭 Session 超时 | 应用尚未确认退出，原 Sharing 已失效。等状态更新后重试关闭。批量关闭时，检查仍保留的条目。 |
| 关窗后任务仍在运行 | 按[生命周期说明](../getting-started/first-session.md#生命周期)重新打开窗口或显式退出。重新打开窗口只会接收新输出。 |
| `Cmd+Shift+D` 的拆分方向与预期不同 | 在 macOS 通用设置中核对[分屏快捷键](../reference/shortcuts.md#macos-可选分屏键位)。默认向右，开启 iTerm2 分屏预设后向下。 |
| MCP 端点无法连接 | 确认桌面端已启用 MCP 服务、地址使用 `127.0.0.1`、端口与设置页一致，并使用最新 Token。 |
| 外部客户端看不到 Session | 重新确认目标 Session 仍处于 Sharing；取消后重新 Sharing 会生成新的输出边界和 Share Text。 |
| 首次共享后观察结果为空 | 在目标终端本地产生一行无敏感信息的输出，再让客户端按[首次共享步骤](../getting-started/share-a-session.md#操作步骤)核对。查看当前输出无需提升审批模式。 |
| 返回 `EXECUTION_CONTEXT_REQUIRED` 或 `EXECUTION_CONTEXT_STALE` | 停止提交命令，调用 `synapse_observe`（必要时 `tail: true`）获取新的 `executionContextId`，把它作为 `expectedContextId` 传入。 |
| 返回 `SESSION_NOT_READY` | 等待当前 Shell/SSH/嵌套 Shell 提示符稳定；不要循环调用 `synapse_status` 或盲目重试。 |
| 返回 `APPROVAL_TIMEOUT` 或 `APPROVAL_DENIED` | 检查审批模式和用户裁决；重新提交前确认命令仍符合当前意图。 |
| 返回 `INPUT_WRITE_UNKNOWN`、`INTERACTIVE_START_WRITE_UNKNOWN` 或 `EXECUTION_WRITE_UNKNOWN` | 对应的输入、启动命令或结构化命令可能已经写入；不要自动重放，先重新观察并让用户判断可能已经发生的影响。 |
| 「检查更新」或「重试检查」暂不可用 | 上次检查发起后 30 秒内不能再次检查。等检查结束且剩余时间归零再试。离开设置页不会重置倒计时，下载、取消和手动下载入口不受此间隔限制。 |
| 下载或安装更新失败 | 检查网络连接，按[更新指南](updates.md)重新下载或手动安装。重启后核对实际版本。 |
| 主题或分屏键位保存失败 | 重新进入设置，核对[上次保存的值](../reference/settings.md#通用设置)，检查设置目录是否可写后重试。关闭自定义配色后，编辑器显示当前内置色。 |
| 设置恢复默认值 | 退出应用，检查 Electron `userData` 下的 `settings/` 与 `mcp/` 是否出现 `*.corrupt-*`。按[恢复损坏的设置文件](#恢复损坏的设置文件)处理。 |
| 开发时第二个实例直接退出 | 应用只允许一个实例持有 PTY、MCP 端点与设置写入权；并行调试时用 `SYNAPSE_TERM_USER_DATA_DIR` 为每个实例指定不同的 `userData` 目录。 |
| 退出应用后仍有残留进程 | 退出清理最多等待 5 秒；超时后应用会记录未完成的清理项并强制结束。若进程仍残留，打开 DevTools Console 或主进程日志确认是哪个清理环节未完成，并检查是否有外部客户端持有 MCP 连接。 |

## 恢复损坏的设置文件

通用设置、更新偏好与 MCP 配置分别保存在 Electron `userData` 目录下：

- `settings/general.json`：通用设置与主题；
- `settings/updates.json`：自动检查更新偏好；
- `mcp/settings.json`：MCP 端口、审批模式与本机访问 Token。

设置文件无法解析时，应用会先把原文件重命名为同目录下带时间戳的 `<文件名>.corrupt-<时间戳>`，再以默认值继续启动；后续保存会写入新的设置文件，不会覆盖该备份。需要找回设置时：

1. 退出应用，确认没有残留的应用进程；
2. 打开对应的 `.corrupt-*` 文件，核对其中仍想保留的字段；
3. 把备份复制为原文件名（例如 `general.json`），或按备份内容在设置页手动修改；
4. 重新启动应用并检查设置是否生效。

保存过程使用带进程 ID 的临时文件并在完成后原子替换目标文件；目录中遗留的 `.tmp` 文件可安全删除。`.corrupt-*` 备份只用于手动恢复，不会被应用自动清理或删除，确认不再需要时可自行移除。

## 需要报告安全问题

不要在公开 Issue、日志或 Share Text 中放置 Token、密码、真实主机信息或终端输出。安全边界和敏感信息处理见[安全边界](../security/security.md)；报告前先移除环境敏感内容。
