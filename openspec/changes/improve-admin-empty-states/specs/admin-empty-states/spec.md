## ADDED Requirements

### Requirement: Explain missing records

管理端 SHALL 在成功读取的空列表、分析区和配置区展示对应记录类型及下一步提示，并区分无匹配记录。

#### Scenario: No matching data

- **WHEN** 列表筛选无结果
- **THEN** 提示筛选范围，允许清除条件恢复列表，不修改业务数据

#### Scenario: Empty collection

- **WHEN** 成功返回空集合且无筛选
- **THEN** 展示空提示和适用的创建入口或数据来源，不展示空表头

### Requirement: Preserve request state

管理端 SHALL 区分加载、失败与空数据。

#### Scenario: Read fails

- **WHEN** 读取列表失败
- **THEN** 显示失败信息和恢复方式，不以无记录代替失败
