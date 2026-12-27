# Design

## Context

[提案](proposal.md)中的两个视图各自得到完整的本地列表。全部会话使用 SessionSummary，设置使用 SharedMcpSession。两者都提供 id 和 title。依据 CONTEXT.md 的 Session 和 Sharing 及 ADR-0014，外部客户端只接触显式共享的 Session。

## Goals / Non-Goals

**Goals:** 让用户按键盘逐项核对撤销对象，满足[两个场景](specs/settings-workspace/spec.md)。

**Non-Goals:** 批量撤销、共享权限变更、额外确认框和外部枚举。

## Decisions

1. 复用「全部会话」的 ID 后缀和名称组合逻辑，放在 Renderer 的 session-alias 模块，输入只需 id 和 title。比逐项朗读完整 UUID 简短，比列表序号更便于对照真实 ID。设置和弹层都只依赖该模块。
2. 以当前已共享列表判断同名。私有项无需参与，减少无关朗读。行内仍显示完整 ID，撤销回调沿用原始 ID 和 DesktopApi.mcp。Main、适配器和包出口沿用现有契约。

## Risks / Trade-offs

列表更新后后缀可能缩短。用同尾、短 ID、重排及移除后的组件或浏览器断言核对。目标错误时回退本次 Renderer 与配套测试、指南，保留原有完整 ID 和行操作。无数据迁移。
