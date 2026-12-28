# 迭代状态

- 项目为 superhuangzy/synapse-term。起点 `origin/master` = `3d7c56cb65d904fb854b2d7ece179049c3c2a611`，集成分支 `auto/iteration`，交付分支 `feat/session-navigation-iteration`。
- 方向为核心流程提效 / 用户体验提升，优先多 Session 导航、Sharing 及目标辨认。每 3 轮评估重构，连续 2 个完整空轮收敛，单项最多修复 3 次，每轮自愈预算 15，AUTO_MERGE=false。
- [第 7 轮](ROUNDS/round-7.md) · `round-7-done` 与 `auto/iteration` 已核对为 `441a8b2`。REQ-005 已[归档](../../openspec/changes/archive/2026-12-28-focus-expanded-pane-after-collapse/tasks.md)，自愈 10/15。
- [第 8 轮](ROUNDS/round-8.md) · `auto/round-8`，轮初 `441a8b2`，连续空轮 0/2，自愈 12/15。P1–P5 DONE，Codex 验收通过。REQ-007 [任务](../../openspec/changes/select-session-from-empty-pane/tasks.md) all_done 3/3。P4 `f48b4cf`。Codex 修复 [FIX-012 至 FIX-016](P5-8.md)，Galileo、Singer、Halley 复核通过。Vitest 828/5、浏览器 83/3、真实 Electron 3/3。下一步由 Codex 评估多次异步归焦错误及终端命令传递路径。
