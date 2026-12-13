## Why

预研（2026-12-13）确认四条 P0 稳定性缺陷：应用没有单实例锁，双实例共享 `userData` 会争抢 MCP 固定端口 4739 并并发写同一 `.tmp`；设置保存没有写串行化，并发保存可产生损坏 JSON 或 rename 失败，且损坏后静默回默认值、下次保存覆盖唯一副本；审批队列在 Renderer 侧存在交接竞态，裁决一张卡片会无条件清空状态，main 先推送的下一条审批被静默丢弃，只能等 60 秒超时；SessionActor 多处 `void #enqueue(...)` 丢弃 promise，监听器异常会成为未处理拒绝并可能终止主进程，后续 `pty_exit` 也可能丢失。

## What Changes

- 应用启动时申请单实例锁；第二个实例 MUST 退出并把已运行窗口带到前台，不得启动第二套 MCP 端点或第二个设置写入者。
- 设置存储（`general.json`、`settings.json`、`updates.json`）MUST 在单进程内串行保存，临时文件与 rename 步骤 MUST 原子完成；并发保存不得交错。
- 设置文件损坏时 MUST 先把原文件保留为可恢复副本（带时间戳的 `.corrupt-*` 或等价备份），再回退默认值；不得静默覆盖唯一副本。
- Renderer 审批卡片交接 MUST 以请求 ID 为准：裁决或关闭只清除被裁决的那一项，MUST NOT 清空 main 已推送的下一条审批；队列中每一项 MUST 至少展示一次。
- SessionActor 的输出与退出入队任务 MUST 附带拒绝处理；单个事件监听器抛错 MUST NOT 终止进程、阻塞后续输出或阻止 `pty_exit` 送达。

## Capabilities

### New Capabilities

- `local-settings-persistence`: 本地设置文件的串行原子写入、损坏副本保留与恢复语义。

### Modified Capabilities

- `desktop-runtime-assurance`: 增加单实例运行与第二实例聚焦要求。
- `mcp-access`: 增加审批队列交接与投递保证。
- `terminal-sessions`: 增加输出消费者隔离与 PTY 退出送达保证。

## Impact

- `apps/desktop`：`electron-main.ts` 启动流程与 `second-instance` 处理；`general-settings.ts`、`update-preferences.ts`、`packages/mcp-runtime/src/mcp/mcp-settings.ts` 的存储实现；`renderer/app.tsx` 的审批状态交接。
- `packages/terminal-service`：`session-actor.ts` 的入队拒绝处理与监听器隔离。
- 公共 Interface：`GeneralSettingsStore`、`McpSettingsStore` 与 `updatePreferences` 的 `save()` 语义变为串行；调用方无需改签名。
- 文档：`docs/guides/troubleshooting.md` 补充设置损坏恢复说明；`CONTEXT.md` 如新增“设置备份”概念则同批更新。
- 验证范围：`pnpm verify`、`pnpm test:e2e`（审批卡片与窗口生命周期）、`openspec validate harden-runtime-stability --strict`、`git diff --check`。单实例与退出行为需要真实 Electron 冒烟；本变更不涉及打包配置。
