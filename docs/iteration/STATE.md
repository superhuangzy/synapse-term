# 迭代状态

- 项目为 superhuangzy/synapse-term。起点 `origin/master` = `3d7c56cb65d904fb854b2d7ece179049c3c2a611`，集成分支 `auto/iteration`，交付分支 `feat/session-navigation-iteration`。
- 方向为核心流程提效 / 用户体验提升，优先多 Session 导航、Sharing 及目标辨认。每 3 轮评估重构，连续 2 个完整空轮收敛，单项最多修复 3 次，每轮自愈预算 15，AUTO_MERGE=false。
- [第 6 轮](ROUNDS/round-6.md) · `auto/round-6` · `round-6-done`，连续空轮 0/2，自愈 4/15。
- [第 7 轮](ROUNDS/round-7.md) · `auto/round-7` · 轮初 `3abdecad519d28ec9be995e8655d1542f851cdac`，P1–P5 DONE，P6 NO-CHANGE，Codex 验收通过，自愈 9/15。
- REQ-005 对应 `focus-expanded-pane-after-collapse`，3/3，P4 `025109d`，待归档。[P5](P5-7.md) `e74ca58` 修复 FIX-009、010、011，Sagan 只读复核最终差异，Codex 串行门禁通过。同源按键问题触发 P6 复核，未发现值得拆分的等价改动。下一步同步主规格并归档，最后一个可见窗格仍有隐藏 Session 时的初选分歧交 REQ-006。
