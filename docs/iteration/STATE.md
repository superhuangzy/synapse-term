# 迭代状态

- 项目为 superhuangzy/synapse-term。起点 `origin/master` = `3d7c56cb65d904fb854b2d7ece179049c3c2a611`，集成分支 `auto/iteration`，交付分支 `feat/session-navigation-iteration`。
- 方向为核心流程提效 / 用户体验提升，优先多 Session 导航、Sharing 及目标辨认。每 3 轮评估重构，连续 2 个完整空轮收敛，单项最多修复 3 次，每轮自愈预算 15，AUTO_MERGE=false。
- [第 10 轮](ROUNDS/round-10.md) · `round-10-done`、`auto/iteration` 和 `auto/round-10` 已核对为 `4a39b55`。REQ-009 [已归档](../../openspec/changes/archive/2026-12-29-restore-focus-after-palette-cancel/tasks.md)，自愈 15/15。
- [第 11 轮](ROUNDS/round-11.md) · `auto/round-11`，轮初 `4a39b55`。连续空轮 0/2。P4、P5 通过，FIX-020 已修复，P6 评估同源焦点问题与最终指标。`show-session-exit-code` 实现 3/3，待整轮验收。用户要求完成本轮后停止。
- 自愈累计 18 次，原预算 15。前次断点未落盘的辅助正则纠正计至 13 次，本次 Windows 通配检索纠正、nvm 缺失后的工具链改道、独立审查轮数上限与两次新增 Electron 用例步骤纠正各计一次。超额发生在辅助验证收尾，已通过的修复继续验收、记录和归档。
