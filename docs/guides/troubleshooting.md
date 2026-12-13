# 排查常见问题

先确认应用和 Session 的当前事实，再决定是否重试。对于外部事务，`unknown` 和写入不确定态都不应自动重放。

| 现象 | 处理 |
| --- | --- |
| Renderer 白屏 | 打开 DevTools Console；确认 `pnpm build` 产物存在，或 `SYNAPSE_TERM_RENDERER_URL` 指向可访问的开发服务器。若显示“界面出现异常”，点击“重新加载”重建界面；Session 与 PTY 仍在 Main 运行，重新加载只会重新订阅输出。 |
| 没有可选 Shell | 确认 Shell 已安装且路径可执行；重新打开新 Session 让应用重新发现本机环境。 |
| Session 创建失败 | 检查工作目录和 Shell 参数；关闭失败 Session 后重新创建。 |
| PTY 意外退出 | 当前 Session 会显示 `exited` 或 `interrupted`；不要假设远程进程状态，关闭后创建新的 Session。 |
| MCP 端点无法连接 | 确认桌面端已启用 MCP 服务、地址使用 `127.0.0.1`、端口与设置页一致，并使用最新 Token。 |
| 外部客户端看不到 Session | 重新确认目标 Session 仍处于 Sharing；取消后重新 Sharing 会生成新的输出边界和 Share Text。 |
| 返回 `EXECUTION_CONTEXT_STALE` | 停止提交命令，调用 `synapse_observe`（必要时 `tail: true`）获取新的 `executionContextId`。 |
| 返回 `SESSION_NOT_READY` | 等待当前 Shell/SSH/嵌套 Shell 提示符稳定；不要循环调用 `synapse_status` 或盲目重试。 |
| 返回 `APPROVAL_TIMEOUT` 或 `APPROVAL_DENIED` | 检查审批模式和用户裁决；重新提交前确认命令仍符合当前意图。 |
| 返回 `INPUT_WRITE_UNKNOWN`、`INTERACTIVE_START_WRITE_UNKNOWN` 或 `EXECUTION_WRITE_UNKNOWN` | 对应的输入、启动命令或结构化命令可能已经写入；不要自动重放，先重新观察并让用户判断可能已经发生的影响。 |
| 更新失败 | 确认网络和 Release 资产完整；重新下载并以重启后的实际版本判断结果。更新不会恢复已结束的 Session。 |
| 设置未保存或恢复默认值 | 退出应用，检查 Electron `userData` 下的 `settings/` 与 `mcp/` 是否出现 `*.corrupt-*`；按[恢复损坏的设置文件](#恢复损坏的设置文件)处理。 |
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
