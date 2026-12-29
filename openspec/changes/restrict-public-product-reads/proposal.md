## Why

[批次 #2](https://github.com/durunsong/yoyo_mall/issues/2) 的 [#14](https://github.com/durunsong/yoyo_mall/issues/14) 要求顾客只看到已发布商品。主线 `/products` 已有筛选，但共享列表 API 缺省返回全部，详情和实时库存只按 ID 读取。恢复商品结构前，须先统一可见范围。

## What Changes

- 公开列表与数量、商品页、详情 JSON、实时库存只读已发布商品；后台明确请求管理范围并由服务端验权。
- 从 [#39](https://github.com/durunsong/yoyo_mall/pull/39) 的 `improve-catalog-discovery` 分离这条前置修复，允许基于 `main` 单独交付，不需先上线结算、规格或市场迁移。不取代原 Change 或关闭 #14。

## Capabilities

### New Capabilities

- `public-product-visibility`：商品读取范围与后台兼容。

### Modified Capabilities

无。

## Impact

涉及商品列表、详情与实时 GET、服务端商品详情、后台列表。不修改商品状态、写接口、评价发布规则或数据库。数据库结构恢复与 [#35](https://github.com/durunsong/yoyo_mall/pull/35) 的升级前核对独立。
