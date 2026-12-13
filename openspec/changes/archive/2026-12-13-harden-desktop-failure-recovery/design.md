# Design

## Context

`renderer-main.tsx` 直接 `createRoot(...).render(<App />)`，全仓没有 ErrorBoundary。`app.tsx` 的 `closeAllSessions`/`closeRangeSessions` 使用 `Promise.all`，任一拒绝会跳过后续列表清理。`terminal-view.tsx` 的 `writeTerminalData` 在写入前调用 `containsTerminalClearSequence`，命中 `ESC[2J|3J` 就执行 `terminal.clear()` 与 `scrollToTop()`；`terminal-output-state.ts` 用同一个正则匹配 2J 与 3J。`electron-main.ts` 的 `before-quit` 等待 `Promise.allSettled([updates.dispose(), lifecycle.shutdown()])`，没有超时。E2E 当前只启动 Vite 浏览器层。约束见 proposal.md、`docs/development/testing.md` 与 Renderer/Main 边界。

## Goals / Non-Goals

**Goals:**

- 组件异常时用户能看到恢复入口，而不是白屏。
- 批量关闭的每一项都有明确结算，列表与实际 Session 集合保持一致。
- 终端清屏行为符合 xterm 对 2J/3J 的语义，不破坏 scrollback 与写入顺序。
- 应用退出有硬上限，清理挂起不会阻塞进程结束。
- 真实 Electron 生命周期至少有一条自动化或脚本化回归路径。

**Non-Goals:**

- 不捕获事件处理器、异步回调或 preload 之外的错误（ErrorBoundary 的能力边界）。
- 不改变批量关闭的确认对话框、按钮文案或关闭 IPC 契约。
- 不实现终端屏幕仿真或自定义滚动缓冲区。
- 不改变正常退出时的清理顺序与清理内容。

## Decisions

### 1. 顶层 class ErrorBoundary + 最小恢复界面

新增 `RendererErrorBoundary` class 组件，包裹 `renderer-main.tsx` 中的 `<App />`。捕获异常后 `console.error` 记录并渲染恢复界面：错误摘要（不含敏感输出）、说明文案与“重新加载”按钮；按钮调用 `window.location.reload()`。选择 class 组件：React 的错误边界目前只有 class 生命周期；引入 `react-error-boundary` 依赖只为几十行逻辑不划算。替代方案是 Main 监听 `render-process-gone` 并重载窗口，但那只覆盖进程崩溃，不覆盖组件渲染异常。

### 2. 批量关闭改为逐项结算并按结果更新列表

`closeAllSessions`/`closeRangeSessions` 对每个目标调用 `api.sessions.close(id)` 并用 `Promise.allSettled` 收集结果；只有 `fulfilled && value === true` 的 ID 视为已关闭，从 `sessions`、`sharedSessionIds` 与 `outputHistoryRef` 移除；`rejected` 或 `false` 的 ID 保留，并汇总为一条可识别错误。活动 Session 若被移除则清空，由既有选择逻辑挑选下一个。选择 `allSettled` 而非 `all`：需要每项结果，不能因第一项失败丢失其余结算。替代方案是逐个 `await`，会串行化关闭、拉长等待。

### 3. 删除预清屏旁路，交由 xterm 解析 2J/3J

移除 `terminal-view.tsx` 中 `containsTerminalClearSequence` 的预清屏与 `scrollToTop()` 调用，让输出按原顺序写入 xterm；xterm 自身区分 `ESC[2J`（清屏、保留 scrollback）与 `ESC[3J`（清滚动历史）。同时删除 `terminal-output-state.ts` 中不再使用的匹配函数。选择删除而非“只对 3J 调用 clear”：预清屏仍会与同一块中的前序文本倒置，且 `terminal.clear()` 的语义比 3J 更激进；由解析器统一处理最接近真实终端。替代方案是维护自定义清屏状态机，超出本 change 范围。

### 4. 退出清理使用 `Promise.race` 超时，超时后 `app.exit(0)`

`before-quit` 中把清理 Promise 与固定超时（例如 5 秒）race；正常完成时走既有清理与 `app.quit()`；超时时记录未完成项，执行同步监听器移除后调用 `app.exit(0)` 强制结束。选择 `app.exit` 而非再次 `app.quit`：`quit` 仍会触发 `before-quit` 并可能被挂起的清理再次阻塞；`exit` 直接结束进程，满足“有界退出”。替代方案是给每个清理环节单独超时，改动面更大且仍可能被未覆盖环节阻塞。

### 5. 真实 Electron 回归放在独立脚本/CI 步骤，不混入浏览器 E2E

新增或扩展 `smoke-packaged-desktop` 类脚本：启动打包或开发态 Electron，等待窗口出现，验证 `window.synapseTerm` 存在、订阅 `mcp:approval` 通道可用，然后触发正常退出并断言进程在时限内结束。CI 在现有 `verify` 之外增加该步骤（平台按 runner 能力选择）。选择独立脚本：现有 Playwright `webServer` 只起 Vite，改成真实 Electron 会影响全部浏览器用例的启动方式；独立冒烟可按平台条件运行。替代方案是把所有 E2E 迁到 Electron，成本与不稳定风险都更高。

## Risks / Trade-offs

- [ErrorBoundary 无法捕获事件处理器与异步错误] → 规格只承诺渲染/生命周期；其余错误继续由现有 `runtimeError` 提示与日志处理。
- [重新加载会丢失 Renderer 内未持久化的 UI 状态（字号、搜索）] → 这是白屏恢复的代价；Session 与 PTY 仍在 Main，重新订阅即可恢复输出。
- [批量关闭部分失败时列表与 Main 可能短暂不一致] → 保留失败项并展示错误，后续 `sessions:onChanged` 会校正；测试覆盖成功/失败混合。
- [删除预清屏后某些程序的清屏表现与旧版本不同] → 以 xterm 语义为准；真实终端冒烟对比 `clear`、`ESC[2J`、`ESC[3J` 三种路径。
- [退出超时强制结束可能跳过部分清理] → 只在超过固定上限时发生，并记录未完成项；正常路径不受影响。
- [真实 Electron 冒烟在 CI 上可能不稳定] → 先作为独立非阻塞步骤，稳定后再纳入必需检查；记录平台限制。

## Migration Plan

无数据迁移。ErrorBoundary 与退出超时在启动时生效；批量关闭与清屏是行为修正。回滚为整体 revert 本 change：移除 ErrorBoundary 包装、恢复 `Promise.all` 与预清屏、移除退出超时即可，不涉及持久化格式。安全停止条件：若真实 Electron 冒烟在目标平台持续不稳定，保留脚本但标记为非阻塞，并记录手动验证结果。

## Open Questions

（无）
