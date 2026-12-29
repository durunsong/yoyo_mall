# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#14 按真实分类和条件找到商品](https://github.com/durunsong/yoyo_mall/issues/14) · `main` / B · `YO-SHOP-29a464d-12`

## Why

导航主要是通用分类；无效分类可能丢失筛选并展示全部，现有关键词、排序和分页可复用。

## What Changes

- 真实品类或用途做入口，服务端、列表与 URL 统一分类标识、价格和有货筛选，支持逐个移除；搜索优先匹配准确 SKU，零结果给恢复动作。保留可识别的旧 ID/slug 和后退状态。不引入搜索服务或自动推荐算法，联想与搭配先作为后续实验。
- 让顾客从真实分类、用途或准确型号找到已发布商品，并能分享筛选结果、返回原位置或从空结果恢复。
- 不包含：外部搜索服务、自动推荐、联想与搭配实验。

## Capabilities

### New Capabilities

- `catalog-discovery`: 按真实分类和条件找到商品，详见[行为与场景](specs/catalog-discovery/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/components/layout/shadcn-header.tsx、src/components/products/{product-search,product-list-client}.tsx、src/app/products/page.tsx、src/lib/server/products.ts、src/lib/products/query.ts。
- 直接前置：[#6 unify-storefront-localization](../unify-storefront-localization/proposal.md)。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)

## 存量目录读兼容

补充 #14 的发布回归：已有商品库缺少跨境扩展列与规格图列时，首页、目录、详情、实时规格及消费这些数据的购物车和心愿单仍应能读取原有商品。保留新库数据，不推断缺失属性、不改变交易规则、不以此替代 #7 数据库升级。
