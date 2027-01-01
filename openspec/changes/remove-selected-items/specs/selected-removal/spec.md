## ADDED Requirements
### Requirement: 心愿单一致性
商城 SHALL 在成功移除后同步展示心愿单数量。
#### Scenario: 用户删除一条
- **WHEN** 页面删除成功
- **THEN** 导航与侧栏同步减少，清空后不显示数字，迟到的旧读取不得恢复该项

### Requirement: 范围内删除
列表 MUST 只删除确认的可选项。
#### Scenario: 用户取消或更换范围
- **WHEN** 确认取消或列表换页
- **THEN** 不提交或携带旧选择
#### Scenario: 购物车已变化
- **WHEN** 所选行数量变更或不属于当前用户
- **THEN** 拒绝整个批次并重读，不改未选行
#### Scenario: 后台部分失败
- **WHEN** 部分删除受限
- **THEN** 反馈结果并保留未删除记录
