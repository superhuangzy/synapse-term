# Design

## Context

[提案](proposal.md)的 REQ-001 落在 Renderer 的 AllSessionsPopover。现有入口同时使用筛选结果与完整的 Session 摘要，状态由 getSessionAvailability 生成。最多 20 项，真实 ID 来自 Session runtime 的 UUID。可观察结果见[增量规格](specs/desktop-terminal/spec.md)。

## Goals / Non-Goals

**Goals:** 让用户在按 Enter 或请求关闭之前就能核对目标，键盘和指针使用同一结果。

**Non-Goals:** 排除终端内容搜索、目录探测、切换预览、改写名称与调整标签顺序。

## Decisions

- 复用触发搜索和重新渲染时的同一筛选函数。读取中文状态和原始值，ID 至少输入 4 位才参与片段匹配，完整短 ID 也可命中。这样搜索单个字母时，随机 UUID 不会挤入大量无关行。搜索框提示可用线索。
- 在全部摘要中比较同名项，从 ID 末 4 位起，发生碰撞时向前延长。按筛选后行号标记会随查询变化，显示完整 UUID 会挤占名称。把后缀放在名称截断区域外，随选择与关闭控件的名称一同读出。长后缀允许折行。
- 只用已有 props 和受限摘要。WorkspaceOverlays 继续按完整 ID 选择或请求确认，候选消失后沿用空候选保护。Main、preload 和外部客户端无需新接口。遵循 ADR-0001、0013、0020。后缀是现有标识的局部呈现，无新增领域概念或难以撤回的决策。

## Risks / Trade-offs

- 窄窗重名项可能与已共享、新输出提示竞争空间。检查 360 和 420 像素、长中文名称、浅深色和控件命中区域。
- 用户可能把短后缀用作外部调用参数。工作区指南明确其本地查找用途，外部客户端仍按完整 ID 寻址已 Sharing 的 Session。

## Migration Plan

仅本机显示和筛选规则发生变化，无数据迁移。需要回退时一并撤销弹层、测试和指南提交，按逆向增量恢复主规格。
