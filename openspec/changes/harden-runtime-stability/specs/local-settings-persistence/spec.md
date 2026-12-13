# local-settings-persistence Specification

## Purpose

规定 Synapse Term 本地设置文件（如通用设置、MCP 设置与更新偏好）的串行原子写入、损坏副本保留和默认值回退语义，保证用户设置不会因并发保存或文件损坏被静默丢失。

## ADDED Requirements

### Requirement: Serialized Atomic Settings Writes

每个本地设置文件的保存 MUST 在单进程内串行执行：同一文件的并发保存请求 MUST 按调用顺序逐个完成，不得交错写入同一临时文件或并发执行 rename。一次保存 MUST 先写完整临时文件再原子替换目标文件；保存失败 MUST 保留上一个有效文件，不得留下半写状态。保存成功后的目标文件 MUST 是完整可解析的 JSON。

#### Scenario: Concurrent saves do not corrupt the file

- **WHEN** 两个设置更新在同一文件上几乎同时触发保存
- **THEN** 两次保存 MUST 串行完成，最终文件 MUST 是其中一次完整保存的结果，不得出现截断、混合或无法解析的内容

#### Scenario: Save fails before rename

- **WHEN** 写入临时文件或 rename 失败
- **THEN** 目标文件 MUST 保持保存前的有效内容，错误 MUST 返回给调用方，不得把内存状态当作已持久化

#### Scenario: Settings remain parseable after repeated saves

- **WHEN** 同一设置文件被连续保存多次
- **THEN** 每次保存完成后文件 MUST 可被 JSON 解析并通过对应设置校验

### Requirement: Corrupt Settings Preservation

设置文件存在但无法解析或未通过校验时，加载 MUST 在回退默认值之前把原文件保留为可恢复副本（带时间戳的 `.corrupt-*` 或等价备份），并记录可诊断的日志。后续保存 MUST NOT 删除或覆盖该备份。文件不存在时 MUST 直接使用默认值，不创建损坏备份。

#### Scenario: Corrupt settings are backed up before defaults

- **WHEN** 应用启动时读取到一个无法解析的设置文件
- **THEN** 系统 MUST 先把原文件复制或重命名为带时间戳的备份，再以默认值继续启动，并记录日志

#### Scenario: Next save keeps the corrupt backup

- **WHEN** 系统因损坏文件回退默认值后用户修改设置并触发保存
- **THEN** 新设置写入目标文件，损坏副本 MUST 仍然保留，不得被覆盖或删除

#### Scenario: Missing settings create no backup

- **WHEN** 设置文件从未存在
- **THEN** 系统 MUST 使用默认值，且 MUST NOT 创建损坏备份
