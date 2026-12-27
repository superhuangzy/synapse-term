# 首次共享 Session

本次验证只使用观察工具。完成后，外部客户端可以读到你在共享后生成的一行示例输出。

## 前置条件

- 已创建并运行一个 Session。
- 已准备好要使用的外部客户端，例如 Codex。
- 选择一个可供外部客户端读取的 Session，确认其中没有不应共享的内容。首次验证可保持默认的[只读审批模式](../guides/approvals.md)。

## 操作步骤

1. 打开「设置」→「MCP 服务」，启用内嵌 MCP Server。
2. 在外部客户端的 MCP 连接设置中填写桌面端显示的服务地址和请求头，按[连接指南](../guides/connect-external-client.md#配置-mcp-连接)完成配置。
3. 在目标 Session 的操作菜单选择「共享到 MCP」。确认信息窗口中的服务状态和审批模式。模式显示未知时，到设置页核对。
4. 选择「复制共享提示词块」，再按 `Escape` 关闭信息窗口。这样会保留共享，方便你回到终端。
5. 等本地 Shell 提示符出现后，输入 `echo SYNAPSE_OK` 并按回车，确认终端出现单独一行 `SYNAPSE_OK`。
6. 将刚复制的 Share Text 粘贴给外部客户端，明确要求此次只观察。让它携带共享的 `sessionId` 先调用 `synapse_status`，再调用 `synapse_observe`。确认返回的 `output` 中有单独一行 `SYNAPSE_OK`。如果只看到 `echo SYNAPSE_OK`，还需要等待命令输出。

如果看不到这行文字，确认输出产生在本次共享之后，并用 `tail: true` 查看最近一页。`not_ready` 表示当前 PTY 环境还没有通过执行前验证，仍可观察输出。

Share Text 不包含 Token。不要把 Token 放进 URL、`sessionId`、`command` 或公开对话中；只将它作为 MCP 连接的 Authorization 请求头配置。

## 需要执行命令时

验证读取成功后即可停止。只有在你需要外部客户端执行命令且审批模式允许时，才继续[运行普通命令或交互事务](../guides/connect-external-client.md#运行普通命令)。提交前先重新观察，将 `executionContextId` 作为 `expectedContextId` 传入。

完整参数、字段和错误码见 [MCP 工具参考](../reference/mcp-tools.md)；连接配置和停手条件见[连接外部客户端](../guides/connect-external-client.md)。

## 取消共享

从目标 Session 的菜单打开「查看共享信息」，点击「取消共享」。也可以在「设置」→「MCP 服务」的「已共享 Session」列表中核对完整 ID，再取消该行的共享。同名时，读屏软件会在按钮名称中读出 ID 后缀，末 4 位相同就多读几位。

回到工作区，确认目标 Session 的共享徽标已消失。此时原外部事务句柄、待决审批和共享输出历史失效。重新共享从新的输出边界开始。

Token 吊销、MCP 服务关闭、Session 退出或应用退出也会使外部访问失效。
