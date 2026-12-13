# Design

## Context

当前风险分类位于 `packages/mcp-runtime/src/mcp/policy-engine.ts`，以“按 `;`/`|`/`&` 切段后的首个非控制关键字 token”查白名单，参数只用于 `sysctl -w`、`sort -o`、`rm -r` 三个特例；`env`、`find`、`sed` 因此被整体视为只读。审批通知在 `apps/desktop/src/main/electron-main.ts` 的 `notifyBackgroundApproval` 中直接读取广播 payload 的 `command`。脱敏位于 `secret-redactor.ts`，以固定正则列表加 16 KiB 流式 carry 处理跨块凭据。调用方身份是 `mcp-controller.ts` 的模块常量 `CALLER`，`McpToolRuntime.callTool` 不接收连接信息；`embedded-mcp-server.ts` 已为每个 Streamable HTTP 会话维护独立 `transport.sessionId`，但该 id 未传入工具管线。

约束：`CONTEXT.md` 与 ADR-0015 要求 `managed` 只自动放行低危写类，高危与未分类必须进入审批卡片；规格要求外部客户端只操作自己的事务，且脱敏在三档模式下统一生效。

## Goals / Non-Goals

**Goals:**

- 让风险分类对“只读基础命令 + 写/执行参数”的组合给出保守结论，消除 `managed` 下的无卡片放行路径。
- 让系统通知不再成为命令与凭据的旁路输出通道。
- 让脱敏覆盖真实终端输出中常见的私钥、Basic 认证、裸令牌和 password 参数形式，包括跨块与跨页。
- 让每个 MCP 连接成为独立调用方，事务、租约、幂等记录和审批按连接归属。

**Non-Goals:**

- 不引入完整 Shell 解析器，不承诺解析别名、函数、动态替换或远程 Shell 的真实语义。
- 不改变八个工具的参数 Schema、错误码集合与审批卡片布局。
- 不改变 Sharing 的输出边界、保留窗口或分页协议。
- 不把外部客户端身份持久化，也不引入多用户或远程端点模型。

## Decisions

### 1. 参数级规则采用“基础命令 + 选项/子命令表”，无法解析时保守降级

在 `PolicyEngine` 内为高风险基础命令增加参数检查函数，复用现有 tokenizer 与分段逻辑：

- `find`：出现 `-delete`、`-exec`、`-execdir`、`-ok`、`-okdir`、`-fprint*` 时返回 `mutating`；出现 `-delete` 或 `-exec*` 时按 `destructive` 处理。
- `sed`：出现 `-i`/`--in-place` 时返回 `mutating`。
- `env`：跳过 `env` 自身的选项与 `NAME=value` 赋值，取第一个剩余 token 作为被包裹程序，递归按该程序分类；无剩余 token 或无法解析时返回 `unknown`。
- `npm`/`pnpm`/`yarn`：`install`、`add`、`remove`、`run`、`exec`、`dlx`、`create` 等执行类子命令返回 `unknown`；`ls`、`view`、`why` 等查询子命令保持 `read_only`。
- `kill`/`pkill`/`killall`/`truncate`/`rm`：返回 `destructive`。

选择表驱动而非引入 `bash-parser`：解析器仍无法解析别名与远程 Shell，且新增依赖会把安全结论建立在未验证的 AST 上；表驱动可把每条规则与 ADR-0015 的高危表逐条对应，并用参数矩阵测试锁定。代价是规则是枚举式的，新命令默认落到 `unknown`（`managed` 下弹卡），符合保守原则。

### 2. 调用方身份取 MCP 传输会话 ID，并沿工具调用链显式传递

`embedded-mcp-server.ts` 在注册工具时把 MCP SDK 请求上下文中的 transport session id 作为 `callerId` 传入 `runMcpTool`；`McpToolRuntime.callTool` 增加该参数，`McpController.#context()` 用它构造 `ExternalCaller`（`kind: 'mcp'`，`id` 为连接 id，显示名保持“MCP 外部客户端”）。连接关闭时 `transport.onclose` 通知 controller 清理该 `callerId` 的租约、事务句柄、输入去重记录与挂起审批。

选择 transport session id 而非 token 或自定义 header：token 由所有客户端共享，无法区分；自定义 header 由客户端提供，不可信；transport session 由服务端生成并与连接生命周期绑定，是唯一可验证的连接身份。代价是重连即换身份，旧事务句柄与幂等记录不可复用；这是有意的安全取舍，规格要求重连后重新 observe。

### 3. 通知内容由 Main 侧白名单字段构造

`notifyBackgroundApproval` 不再读取 payload 的 `command`，只读取 `sessionAlias`、`sessionId` 与 `risk`，正文固定为“外部客户端请求执行高危命令，请在 60 秒内裁决”加会话与风险信息。审批卡片仍通过完整 payload 展示命令。选择在 Main 侧过滤而非新增独立 IPC 事件：广播 payload 同时服务卡片与重连恢复，新增事件会扩大 IPC 契约；白名单构造加单测即可防止回归。

### 4. 脱敏扩展为“正则列表 + 有界 PEM 块状态”

在 `PATTERNS` 增加：PEM 私钥块（`-----BEGIN [A-Z ]*PRIVATE KEY-----` 到对应 `-----END [A-Z ]*PRIVATE KEY-----`，含 `OPENSSH`/`RSA`/`EC`/`PGP`）、`Authorization|Proxy-Authorization: Basic <base64>`、`sk-[A-Za-z0-9_-]{8,}`、`sk-ant-…`、`xox[bp]-…`、`github_pat_…`、`-p <value>` 与 `--password[= ]<value>`。`findOpenSecretStart` 增加 PEM 起始行检测；流式 carry 在 PEM 未闭合时最多保留 16 KiB，超限按既有策略输出 `[REDACTED]` 并丢弃余下块。选择状态化 carry 而非仅整段正则：PTY 输出按块到达，整段正则无法处理跨块私钥；16 KiB 上限沿用现有背压边界，避免无界内存。

### 5. 事务归属校验复用现有账本键，不新增第二套身份

`external-tool-pipeline.ts` 已把 `context.caller` 传入租约、输入账本与事务账本；本变更只保证 `caller.id` 是连接级唯一值。非所属连接的 `wait`/`interrupt`/事务内 `input`/`finish` 在账本查找阶段即返回 `TRANSACTION_NOT_FOUND`，与既有“未知事务不泄露存在性”的语义一致。选择不新增独立所有权表：现有账本已按 caller 分区，重复建表会引入一致性风险。

### 6. 审批请求携带调用方身份并在连接关闭时取消

`ApprovalRequest` 增加 `callerId`；`ApprovalQueue` 增加按 `callerId` 取消的方法。连接关闭时 controller 调用该方法，避免用户对已断开客户端留下的卡片做出无意义裁决。选择取消而非保留：审批结果无法回传给已关闭连接，保留只会占用队列并误导用户。

## Risks / Trade-offs

- [参数规则枚举不全，仍可能漏判新命令] → 未识别命令默认 `unknown` 并在 `managed` 下弹卡；新增规则必须同时补参数矩阵测试与 `docs/guides/approvals.md` 示例。
- [`env` 递归分类可能被 `env -S`/嵌套包装绕过] → 无法解析剩余 token 时返回 `unknown`；测试覆盖 `env sh -c` 与多层包装。
- [重连后幂等记录失效，客户端盲目重试可能重复写入] → 规格明确连接关闭销毁记录，错误指引要求重新 observe；`INPUT_WRITE_UNKNOWN` 语义不变。
- [PEM 流式 carry 增加主进程内存与延迟] → carry 上限 16 KiB，与现有 `MAX_STREAM_CARRY_BYTES` 一致；超限立即打码并释放。
- [通知过滤后用户可能不知道具体命令] → 审批卡片仍展示全文；通知只承担“去裁决”的提示职责。
- [连接关闭取消审批可能让用户正在阅读的卡片消失] → 仅在对应连接已断开时取消；卡片文案与队列计数随队列推进刷新。

## Migration Plan

无数据迁移。行为变化只影响 MCP 外部调用与审批展示；旧版本客户端无需改协议。回滚为整体 revert 本 change：恢复常量 `CALLER`、通知读取命令与旧脱敏列表即可，不涉及持久化格式。安全停止条件：若发现 `managed` 下出现新的无卡片高危放行，先恢复 `read_only` 默认并停止端点，再修复规则。

## Open Questions

（无）
