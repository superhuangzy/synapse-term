# Tasks

## 1. 参数级风险分类

- [ ] 1.1 在 `packages/mcp-runtime/src/mcp/policy-engine.test.ts` 先补失败用例矩阵：`find -delete`/`find -exec`、`sed -i`、`env rm -rf`/`env sh -c`、`npm install`/`pnpm dlx`、`kill`、`truncate`、`rm -f` 均不得为 `read_only`，且 `managed` 下不得自动放行；运行该测试确认红
- [ ] 1.2 在 `policy-engine.ts` 实现基础命令 + 参数/子命令判定（`find`、`sed`、`env`、包管理器、`kill`/`truncate`/`rm`），复用现有 `RiskReason` code；运行 1.1 用例转绿，并确认既有只读用例不回归
- [ ] 1.3 在 `docs/guides/approvals.md` 补充参数级分类示例与 `managed` 放行边界；运行 `pnpm format:check` 与 `pnpm docs:check`

## 2. 输出脱敏扩展

- [ ] 2.1 在 `packages/mcp-runtime/src/mcp/secret-redactor.test.ts` 先补失败用例：PEM 私钥块、`Authorization: Basic`、`sk-`/`xoxb-`/`github_pat_`、`-p value` 与 `--password[= ]value`，以及跨块/跨页切分；运行测试确认红
- [ ] 2.2 在 `secret-redactor.ts` 扩展 `PATTERNS` 与 `findOpenSecretStart`，为未闭合 PEM 块增加有界 carry；运行 2.1 用例转绿，并确认既有 Bearer/JWT/AWS 用例不回归
- [ ] 2.3 在 `docs/security/security.md` 的脱敏边界补充新增凭据类别；运行 `pnpm format:check` 与 `pnpm docs:check`

## 3. 按连接派生的调用方身份

- [ ] 3.1 在 `packages/mcp-runtime/src/mcp/embedded-mcp-server.test.ts` 或新建隔离测试中先补失败用例：两个 MCP 连接对同一 Session，连接 B 使用连接 A 的 transactionId 调用 `synapse_wait`/`synapse_interrupt`/事务内 `synapse_input`/`synapse_finish_interactive` 均返回 `TRANSACTION_NOT_FOUND`，且 PTY 无写入；运行测试确认红
- [ ] 3.2 将 MCP transport session id 从 `registerMcpTools` 传入 `runMcpTool` 与 `McpToolRuntime.callTool`，在 `McpController.#context()` 构造连接级 `ExternalCaller`；运行 3.1 用例转绿
- [ ] 3.3 为 `ApprovalRequest` 增加 `callerId`，在连接关闭时清理该调用方的租约、事务句柄、输入去重记录与挂起审批；补连接关闭取消审批的测试并通过
- [ ] 3.4 在 `CONTEXT.md` 增加“调用方身份（Caller Identity）”词条并说明连接级生命周期；运行 `pnpm format:check` 与 `pnpm docs:check`

## 4. 审批通知内容收紧

- [ ] 4.1 在 `apps/desktop/src/main` 的通知测试中先补失败用例：审批 payload 含命令时，通知标题与正文不得出现命令原文、前缀、参数或凭据；运行测试确认红
- [ ] 4.2 改写 `notifyBackgroundApproval`，只从白名单字段构造通知正文；运行 4.1 用例转绿，并确认审批卡片仍收到完整命令
- [ ] 4.3 更新 `docs/guides/approvals.md` 中关于后台通知的说明；运行 `pnpm format:check` 与 `pnpm docs:check`

## 5. 整体验证

- [ ] 5.1 运行 `pnpm verify`、`pnpm test:e2e`、`npx -y @fission-ai/openspec validate harden-mcp-external-call-boundary --strict` 与 `git diff --check`，记录实际结果；未运行或受阻的检查必须如实记录
