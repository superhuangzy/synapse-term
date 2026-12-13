# Design

## Context

`electron-main.ts` 直接 `await app.whenReady()` 后创建窗口，全仓没有 `requestSingleInstanceLock`。三个设置存储（`general-settings.ts`、`update-preferences.ts`、`mcp-settings.ts`）各自实现“写固定 `.tmp` 再 rename”，没有进程内串行化；`load()` 在解析失败时静默返回默认值。审批卡片由 Main 的 `ApprovalQueue` 串行推送，但 Renderer 的 `decideApproval` 在 `finally` 中无条件 `setApprovalRequest(undefined)`。`SessionActor.#emit` 直接同步调用监听器，三处 `void #enqueue(...)` 没有拒绝处理；`#enqueue` 内部把队列恢复为 resolved，但返回的 `next` 仍可能成为未处理拒绝。约束见 proposal.md 与 `CONTEXT.md`、ADR-0013 的本地单用户边界。

## Goals / Non-Goals

**Goals:**

- 保证任意时刻只有一个应用实例持有 PTY、MCP 端点与设置写入权。
- 保证设置保存在并发、失败与损坏三种情况下都不丢用户数据。
- 保证审批队列中的每一项都能被用户看到并裁决，不被交接竞态吞掉。
- 保证单个输出消费者异常不会影响 Session、其他消费者或进程存活。

**Non-Goals:**

- 不引入跨进程文件锁；单实例锁负责排除第二个写入者。
- 不改变设置文件格式、字段或校验规则。
- 不改变审批卡片的 UI 结构、超时时长或三档审批语义。
- 不改变 Session 输出顺序、分片规则或 PTY 生命周期语义。

## Decisions

### 1. 单实例锁在 `whenReady` 之前申请，第二实例只负责聚焦

在 `electron-main.ts` 模块入口调用 `app.requestSingleInstanceLock()`；未获得锁时立即 `app.quit()` 并停止后续初始化。获得锁后注册 `second-instance` 监听：有窗口则 `restore/show/focus`，无窗口则调用现有 `createWindow()`。选择在 ready 前申请而非窗口创建后：MCP 端点与设置加载发生在 ready 阶段，晚申请会允许第二个实例短暂绑定端口或写文件。替代方案是文件锁或命名互斥体，需要自己处理陈旧锁与跨平台差异；Electron 内置锁与 `second-instance` 事件已覆盖三平台。

### 2. 设置存储增加进程内 promise 链，损坏文件先备份再回退

每个存储工厂持有一个 `#writeQueue: Promise<void>`；`save()` 把实际写入挂到链尾，链尾永远以 resolved 继续（`then(task, task)`），调用方仍收到本次写入的拒绝。写入步骤保持“写临时文件 → rename”，临时文件路径带进程 ID 以避免崩溃残留被下一次写入误用。`load()` 区分 `ENOENT` 与其他错误：非 `ENOENT` 时先把原文件 rename 为 `${path}.corrupt-${timestamp}`，rename 失败则记录错误并继续回退默认值；随后返回默认值。

`apps/desktop` 的两个存储共用一个本地 helper；`packages/mcp-runtime` 的 `mcp-settings.ts` 保持包内实现，复制同样的最小链式逻辑。选择复制而非把 helper 放进 `domain`：设置文件 I/O 不属于领域模型，跨包共享会把文件系统关注点带入下层；两处逻辑各约二十行，测试可分别覆盖。

### 3. 审批交接以请求 ID 为条件更新，而不是无条件清空

`decideApproval` 在 `finally` 中改为函数式更新：仅当当前状态仍是刚裁决的 `approvalRequest.id` 时才清空；若 Main 已推送下一条，则保留新状态并继续显示。Main 侧顺序不变（`finish → showNext → broadcast` 先于 invoke 回复），因为该顺序保证下一张卡片尽早可见；Renderer 负责幂等消费。替代方案是调整 Main 顺序让回复先到，但会延迟下一张卡片并依赖 IPC 调度，不能根治竞态。

### 4. `#emit` 逐监听器隔离，`#enqueue` 调用点补拒绝处理

`#emit` 对每个监听器单独 `try/catch`，异常写入诊断日志后继续下一个监听器；`terminal_output` 的 sequence 与状态更新在分发前已完成，因此单个消费者失败不影响顺序事实。三处 `void #enqueue(...)` 改为 `void this.#enqueue(...).catch((error) => this.#reportTaskFailure(error))`，其中报告函数只记录日志，不改变 Session 状态。选择逐监听器隔离而非整体 try/catch：整体捕获会让第一个异常跳过后续消费者，仍违反“每个消费者收到同一事件”。

## Risks / Trade-offs

- [单实例锁会阻止开发态同时运行两个构建] → 开发脚本使用不同 `userData` 目录或显式关闭锁的环境变量；文档记录该行为。
- [设置写入链在单个保存挂起时会排队后续保存] → 设置文件很小，写入通常毫秒级；链尾始终恢复，不会永久阻塞。
- [损坏备份可能累积占用磁盘] → 备份只在解析失败时创建；`docs/guides/troubleshooting.md` 说明可手动清理，不自动删除用户数据。
- [逐监听器 try/catch 会掩盖监听器缺陷] → 异常必须记录日志并带 Session ID；测试断言日志被调用。
- [Renderer 条件更新依赖请求 ID 唯一] → `ApprovalQueue` 已用单调 ID 生成器；测试覆盖“下一项已推送”的时序。

## Migration Plan

无数据迁移。单实例锁与设置写入链在启动时自然生效；已有 `.tmp` 残留会在下一次保存时被覆盖。回滚为整体 revert 本 change：移除锁申请、恢复无条件清空与直接 `#emit` 调用即可，不改变持久化格式。安全停止条件：若单实例锁导致正常升级或重启无法启动，先移除锁申请并保留其余修复。

## Open Questions

（无）
