# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#8 让首页优先展示真实商品和运营配置](https://github.com/durunsong/yoyo_mall/issues/8) · `main` / A · `YO-SHOP-29a464d-06`

## Why

首页主视觉未消费现有配置；促销、规模指标和补位分类写死；空数据一直显示骨架。手机英文促销卡内容超过固定高度，推荐区排在统计之后。

## What Changes

- 复用现有配置和商品查询，首屏一张场景主图、具体主张和一个主入口；提前展示可售商品、真实分类。精选由运营指定，新品按上架口径，不能拿最新冒充畅销。兼容旧配置，缺依据即隐藏，不开发页面搭建器或指定品牌品类。
- 让运营已发布的主图、精选与真实可售商品在首页前两屏可见，少量数据和空库都不依赖虚构内容。
- 不包含：页面搭建器、预设品牌品类或未经证实的营销数字。

## Capabilities

### New Capabilities

- `storefront-home`: 让首页优先展示真实商品和运营配置，详见[行为与场景](specs/storefront-home/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/app/[locale]/page.tsx、src/components/home/home-page-client.tsx、src/lib/server/{products,categories}.ts、/admin/home-config、/api/home-config、/api/home-banners。
- 直接前置：无，可独立开始。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
