# Proposal

## Why

原币核对页的浏览器默认折叠标记、连续下划线和原始时间串难以扫读。市场报表、审核、版本记录等入口也使用相同的原生折叠结构。

## What Changes

- 统一折叠标题的展开指示、触达面积和键盘反馈，整理密集的明细列表。
- 分开显示时间范围、待核对原因、订单记录和空状态。

## Capabilities

### New Capabilities

- `disclosure-lists`: 折叠标题、明细链接和核对状态的可读性与操作。

### Modified Capabilities

无。

## Impact

涉及共享 CSS、后台展示组件及浏览器测试，不改接口、权限、统计口径、订单数据或路由。
