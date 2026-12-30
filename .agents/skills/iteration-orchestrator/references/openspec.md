# OpenSpec 变更流程

每个入选需求都先写成一个可追溯的 OpenSpec 变更。沿用目标仓库的工作流、schema、模板和语言。以下命令已按 OpenSpec 2.4.2 默认 `spec-driven` 流程核对，尖括号需替换为实际值。其他版本先看项目指令和 CLI 帮助，按相同验收目的选择等价操作。

## P3　选择变更与能力

1. 读取项目配置和 `openspec context --json` 确认实际规划位置，检查外部 store 与既有工作流。只有确认项目尚未初始化、没有配置其他规格库时，才在目标项目执行 `openspec init . --tools none --scope project --no-copilot-cloud`。优先使用项目已有 CLI。
2. 用 `openspec list --json` 检查活动变更，`openspec list --specs --json` 检查已生效能力，必要时用 `openspec list --archived --json` 找回已归档记录。阅读相关规格的完整场景。续跑复用原变更，遇到他人正在修改同一要求时先查明依赖和归属。
3. 新变更才运行 `openspec new change <change-id> --json`。用简短的 kebab-case 标识变更。把需求编号、变更名、实际路径、关联决策和正式设计链接写回需求池。
4. 运行 `openspec status --change <change-id> --json`。按依赖顺序对每个待写产物执行 `openspec instructions <artifact-id> --change <change-id> --json`，读取模板和依赖，写入指定文件后刷新状态。以 `planningHome`、`changeRoot` 和实际输出路径为准。

## P3　写出可验证的内容

变更默认位于 `openspec/changes/<change-id>/`。主规格位于 `openspec/specs/`。规划期间将拟议行为写在变更目录，验收归档后再核对主规格。

| 默认产物 | 需要明确的内容 |
|---|---|
| `proposal.md` | 谁遇到了什么问题、依据、目标、范围与排除项、涉及的能力、接口及文档 |
| `specs/<capability-path>/spec.md` | 用户或调用者可观察的行为、限制、正常与异常场景。沿用已有能力的完整相对路径 |
| `design.md` | 本次方案、关键选择、兼容性、风险、迁移与回滚。引用领域模型、设计和 ADR，只展开本次差异 |
| `tasks.md` | 按依赖拆成 `- [ ] 1.1 …` 小任务，写清每项验证方法。实现、对应测试和文档在同一任务组，归档放在勾选清单之外 |

按模板选择 `## ADDED Requirements`、`## MODIFIED Requirements`、`## REMOVED Requirements` 或 `## RENAMED Requirements`。新增能力在 `## Purpose` 下按模板写清用途。修改时保留完整要求和适用场景，移除时写明原因和迁移办法。

新增或修改的 `### Requirement:` 使用 `SHALL` 或 `MUST`，至少配一个 `#### Scenario:`，写清 `WHEN` 和 `THEN`。提案中的每个新增或修改能力都要对应一份增量规格。

纯指南需求也要先建变更。仅当没有规格层面的行为变化且当前 schema 支持时，在该变更的 `.openspec.yaml` 声明 `skip_specs: true`，说明原因并省去增量规格文件。提案、设计、任务和验证仍需完成。涉及用户可见行为或契约变化时必须有增量规格。

## P3 → P4　开工检查

```text
openspec status --change <change-id> --json
openspec validate <change-id> --type change --strict --no-interactive --json
openspec instructions apply --change <change-id> --json
```

对同一变更逐项判定，命令退出码和返回内容都要核对。

1. **规划完整。** 默认流程要求 `isPlanningComplete=true`，必需产物均为 `done`，仅接受有依据且 schema 认可的 `skipped`。检查文件正文，空文件、模板注释、占位符和相互矛盾的内容必须修正。
2. **指定变更有效。** 严格校验成功，返回结果中目标变更为 `valid=true`。逐项解决错误，不降低校验级别。
3. **可以执行。** 首次开工要求 `state=ready`、无缺失前置材料且有可执行任务。`blocked` 先补前置材料。续跑遇到 `all_done` 转入验收，避免重复实施。
4. **内容贯通。** Codex 从每项验收条件追到具体场景、任务和验证方法，核对文档影响及回滚办法。把命令、结果、评审结论与变更名写入本轮记录。P3 规格提交成功后，才能分派实现。

任一条件失败，先修复并复验。无法恢复时登记阻塞，保留已有资料。严禁先改代码再倒填规格。

## P4 至轮末　实施、验证和归档

按 `openspec instructions apply` 返回的上下文和任务执行，实际验证通过才勾选。范围、行为或方案改变后，先修订变更并重新运行开工检查。撤回实现时恢复对应的任务、正式文档和需求状态。

整轮验收时，检查实际产物、每个验收场景、文档和回归证据。再次对该变更严格校验，重新运行 `openspec instructions apply --change <change-id> --json`，确认 `state=all_done`、`progress.remaining=0`，且任务与实际工作相符。只有通过整轮验收的变更才能归档。

- 优先使用项目约定的 OpenSpec 归档流程。支持非交互 CLI 时可用 `openspec archive <change-id> -y --json`。记录真实归档位置和主规格差异，核对每条增量是否正确生效。
- 对新增或更新的主规格运行 `openspec validate <capability-path> --type spec --strict --no-interactive`。核对已移除或改名的条目。若明确省略增量，确认主规格未被误改。
- 检查设计、任务、报告和索引中的链接，确保它们能指向归档后的实际位置。
- 若归档中断，先核对活动目录、归档目录及主规格，按已完成步骤恢复。失败、撤回或未完成的工作保留真实状态。归档或复验失败时停止合并，恢复后从检查点继续。
