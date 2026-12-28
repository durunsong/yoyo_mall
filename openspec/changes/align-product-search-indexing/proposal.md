# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#16 让商品分享和搜索索引指向有效页面](https://github.com/durunsong/yoyo_mall/issues/16) · `main` / B · `YO-SHOP-29a464d-14`

## Why

站点默认元信息为中文，商品页未接商品元信息工具，站点地图混入账户与购物车。详情只按 ID 查，服务失败与不存在都可能返回空。

## What Changes

- 复用商品查询和元信息工具，为已发布商品给出本地化标题、主图、规范链接、语言替代和与页面一致的结构化信息；统一域名及可索引范围。保留历史有效商品入口，不承诺排名，不创建大量营销页。
- 让可分享商品链接和搜索索引只指向有效公开内容，并让页面标题、规范地址、语言和在售状态相互一致。
- 不包含：排名保证、批量营销页、另起一套商品路由。

## Capabilities

### New Capabilities

- `product-indexing`: 让商品分享和搜索索引指向有效页面，详见[行为与场景](specs/product-indexing/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/app/{layout.tsx,robots.ts,sitemap.ts}、src/app/products/[id]/page.tsx、src/components/seo/seo-metadata.tsx、src/lib/server/products.ts。
- 直接前置：[#6 unify-storefront-localization](../unify-storefront-localization/proposal.md)。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
