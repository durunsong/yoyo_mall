# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#68 统一市场商品展示与价格筛选](https://github.com/durunsong/yoyo_mall/issues/68) · `main` · B5（二期 · 多市场定价与交易） · `YO-MARKETS-V1-B5`

## Why

首页、列表及详情直接消费商品原价；列表按数据库基础价筛选，格式化固定英文。

## What Changes

- 统一读取当前市场有效价与可售性，覆盖推荐、折扣、心愿单、详情和实时规格；按当前语言格式化并明确币种。按展示价过滤、排序后再分页，价格区间说明币种，缓存区分市场、语言、币种与版本。
- 范围边界：不在浏览器自行换算。保留旧查询入口；切币时明确处理原筛选金额并提示，不把同一数字默认为另一币。

## Capabilities

### New Capabilities

- `market-catalog-pricing`：前台价格、筛选与分页一致性，见[行为与场景](specs/market-catalog-pricing/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/、/products、/categories、/deals、/account/wishlist、/products/[id]、/api/products/[id]/realtime、src/components/products/product-card.tsx、src/lib/server/products.ts。
- 直接前置：[B3 #66 price-market-sellable-units](../2026-12-31-price-market-sellable-units/proposal.md)、[B4 #67 select-shopping-preferences](../2026-12-31-select-shopping-preferences/proposal.md)、[A5 #61 localize-storefront-campaign-content](../2026-12-31-localize-storefront-campaign-content/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
