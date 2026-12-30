# 编码与协作约定

## 编码风格

- 统一使用 UTF-8、LF、两个空格缩进并保留文件末尾换行。
- Prettier 配置为单引号、尾随逗号、100 字符行宽；提交前运行 `pnpm format` 或 `pnpm format:check`。
- ESLint 要求一致的类型导入（`import type`），并禁止显式 `any`。
- 文件通常采用 kebab-case；类型与 React 组件使用 PascalCase，变量与函数使用 camelCase。

## Git 与 PR

每次独立变更都从最新的 `origin/master` 新建短期分支。修复使用 `fix/<主题>`，性能优化使用 `perf/<主题>`，新功能使用 `feat/<主题>`。文档和发布准备随所属变更提交，独立更正流程或文档时使用 `fix/<主题>`。

1. 先运行 `git fetch origin`，再按变更类型建分支，例如 `git switch --no-track -c fix/session-focus origin/master`。
2. 在短期分支提交并同步受影响的文档，运行 `pnpm verify`。禁止直接在 `master` 提交。合并前刷新远端状态，基线变化后重新集成和验证。
3. 常规贡献和要求 PR 的任务使用 `git push -u origin HEAD` 推送短期分支，再用 `gh pr create --base master` 发起 PR。CI 通过后通过 GitHub 合并。
4. Pilot 默认委派本地合并。独立评审和主控验收通过后，确认本地 `master` 干净、无其他工作占用，且待合入提交均在验收范围内，再从该分支用 `git merge --ff-only <已验证的提交>` 快进。连续本地交付时，短期分支需先纳入已验收的本地主线成果。分支保护或用户要求 PR 时走第 3 步。
5. 仅在获得远程同步授权且远端允许时，可将已验收的本地合并结果普通推送到 `origin/master`。若远端分歧，保留本地成果并重新集成验证，禁止强推。核实交付位置后清理已合并且不再使用的短期分支。

- Commit 使用简洁中文动宾短句，采用 `fix:`、`perf:`、`feat:`、`docs:`、`chore:` 等前缀；每个提交只解决一个问题。
- PR 说明背景、变更内容、影响/风险和验证方式，并关联 Issue 或 OpenSpec Change。
- UI 改动提供关键状态的截图或录屏，尤其是窄窗口和主题状态。
- 合并前确认格式、Lint、类型检查和测试通过。
- 禁止提交 `dist/`、`release/`、测试报告、用户数据、凭据、真实主机/IP 等环境敏感信息。

## 边界与依赖

- Renderer 不直接访问 Node API、PTY 或 Session 内部状态；能力必须经过受限 preload API。
- 跨包依赖必须经过公共出口；领域模型不得反向依赖终端服务、Electron 或 UI。
- 保留 Session 的传输无关语义，不把 SSH、跳板机、容器或 WSL 建模成主机资产。
- 外部客户端只能操作用户明确 Sharing 的 Session；不引入自动枚举、远程端点或永久授权。

## 术语与决策

- 优先使用 `CONTEXT.md` 中的 Session、Sharing、Share Text、内嵌 MCP Server、外部客户端、审批模式、审批卡片、会话内放行和风险分类。
- 出现新的稳定领域概念时，在同一变更中更新 `CONTEXT.md`；它只记录术语和边界语义。
- 难以回退、缺少背景会令人困惑，并且来自真实权衡的决定才新增 ADR；模板和索引见 [`docs/adr/`](../adr/README.md)。
- 文档页面先确定读者任务和内容类型，再选择 canonical 目录；规则见[文档维护指南](../maintainers/documentation.md)。
