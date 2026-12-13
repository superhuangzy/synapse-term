## Why

预研（2026-12-13）确认 MCP 外部调用边界存在可实际利用的绕过与泄漏：风险分类只看基础命令名，`env <prog>`、`find -delete/-exec`、`sed -i` 被判为 `read_only`，`npm/pnpm/yarn`、`kill`、`truncate`、`rm -f` 被判为 `mutating`，在 `managed` 档下全部自动放行；审批通知把命令原文前 120 字符写入系统通知，锁屏与通知中心可明文看到密码或令牌；脱敏规则不覆盖 PEM 私钥块、`Authorization: Basic`、裸 `sk-`/`xoxb-` 令牌和 `-p <password>`。同时所有外部客户端共享同一个常量调用方身份，事务归属与输入幂等记录无法区分连接，跨客户端可复用他人的 `inputRequestId` 或事务句柄。

## What Changes

- 风险分类从“基础命令名白名单”升级为“基础命令 + 参数/子命令”两级判定：`find` 的 `-delete`/`-exec`、`sed` 的 `-i`、`env` 后的可执行程序、`sort -o` 等写操作 MUST 归入 `mutating` 或更高；`npm/pnpm/yarn` 的安装、运行脚本类子命令，`kill`、`truncate`、`rm -f` MUST 与 ADR-0015 的高危表对齐，不得在 `managed` 下无卡片放行。
- 审批桌面通知 MUST 只包含“需要审批 + Session Alias/`sessionId` + 风险级别”，不得包含命令原文、凭据片段或可推断命令内容的前缀；审批卡片本身仍展示完整命令。
- 输出脱敏规则扩展：PEM 私钥块（`-----BEGIN ... PRIVATE KEY-----`）、`Authorization: Basic`、裸 `sk-`/`xoxb-` 等常见令牌、`-p <password>`/`--password <value>` 形式 MUST 在进入共享输出历史与外部响应前打码，且跨分页边界保持同一规则。
- 外部调用方身份（Caller Identity）按 MCP 连接派生：每个 Streamable HTTP 会话是独立调用方；事务、输入幂等记录、租约与审批 MUST 使用该身份校验归属，非所属连接调用 `synapse_wait`/`synapse_interrupt`/事务内 `synapse_input`/`synapse_finish_interactive` MUST 返回 `TRANSACTION_NOT_FOUND`，不得泄露或操作他人事务。
- 更新审批指南与安全文档中的分类示例，保持与实现和 ADR-0015 一致。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `mcp-access`: 风险分类证据改为参数级判定；审批卡片通知内容收紧；新增按连接派生的调用方身份及事务归属校验要求。
- `mcp-session-sharing`: 脱敏边界覆盖 PEM 私钥、Basic 认证、裸令牌与 `-p/--password` 形式。

## Impact

- `packages/mcp-runtime`：`policy-engine.ts`、`risk-reasons.ts`、`secret-redactor.ts`、`mcp-controller.ts`、`mcp-tools.ts`、`embedded-mcp-server.ts`、`external-tool-pipeline.ts` 及其测试。
- `apps/desktop`：`electron-main.ts` 的 `notifyBackgroundApproval` 通知内容。
- 公共 Interface：`McpToolRuntime.callTool` 需要携带调用方身份；不改变八个工具的参数 Schema 与错误码集合。
- 文档：`docs/guides/approvals.md`、`docs/security/security.md`、`CONTEXT.md` 新增“调用方身份”词条。
- 验证范围：`pnpm verify`、`pnpm test:e2e`（审批卡片与通知相关回归）、`openspec validate harden-mcp-external-call-boundary --strict`、`git diff --check`。本变更不涉及打包配置，不新增平台冒烟。
