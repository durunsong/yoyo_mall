# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#84 让语言化商品与分类链接可分享](https://github.com/durunsong/yoyo_mall/issues/84) · `main` · E3（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E3`

## Why

首页有语言前缀，列表依赖偏好，商品旧链接支持 ID 和 lang；分享对象可能以另一种语言打开。

## What Changes

- 为首页、目录、分类及商品提供 /{locale}/products、/{locale}/products/{slug}、/{locale}/categories/{slug} 等稳定入口。统一导航、分享和切语生成，旧 ID、slug、无前缀、lang 与原筛选参数可解析，保留历史别名。
- 范围边界：不改支付回跳、账户、后台或 API 地址；URL 语言不重设交易市场，避免重定向环和预取污染。

## Capabilities

### New Capabilities

- `localized-catalog-routing`：语言化路径与旧链接解析，见[行为与场景](specs/localized-catalog-routing/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：src/proxy.ts、src/lib/i18n/locale.ts、src/app/[locale]、/products、/products/[id]、/categories、src/lib/products/query.ts。
- 直接前置：[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)、[B4 #67 select-shopping-preferences](../2026-12-31-select-shopping-preferences/proposal.md)、[C4 #75 publish-localized-store-pages](../2026-12-31-publish-localized-store-pages/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
