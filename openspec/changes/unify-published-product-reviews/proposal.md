# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#15 开放首评并统一公开评价统计](https://github.com/durunsong/yoyo_mall/issues/15) · `main` / B · `YO-SHOP-29a464d-13`

## Why

无评价时不挂载表单，已送达订单的评价入口只到订单详情。卡片、详情分别基于不同大小样本算分，列表另筛公开评价。

## What Changes

- 从商品页空态及已送达订单行直达该商品表单；沿用已有登录、去重及已购标识规则，不把普通评价标为已验证。公开评价统一聚合数量、均分和分布，正文分页。保留评价总开关，不扩建积分、返现或审核系统。
- 让无评价商品也能收到第一条评价，顾客在商品卡、详情和评价列表看到同一套公开评分与购买标记。
- 不包含：改变现有登录和已购资格、积分返现或扩建审核系统。

## Capabilities

### New Capabilities

- `published-product-reviews`: 开放首评并统一公开评价统计，详见[行为与场景](specs/published-product-reviews/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/components/products/{product-detail-client,product-reviews,product-card}.tsx、src/lib/server/products.ts、src/app/api/products/[id]/reviews、src/app/account/orders。
- 直接前置：[#6 unify-storefront-localization](../unify-storefront-localization/proposal.md)。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
