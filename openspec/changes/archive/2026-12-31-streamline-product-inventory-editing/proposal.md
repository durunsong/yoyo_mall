# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#76 统一商品编辑与库存预警](https://github.com/durunsong/yoyo_mall/issues/76) · `main` · C5（三期 · 后台与店铺装修） · `YO-MARKETS-V1-C5`

## Why

商品表单集中在商品页，前台已有规格、库存预留和评价能力，需要按运营任务组织。

## What Changes

- 按基础、媒体、规格库存、市场定价、翻译、物流、SEO、销售范围分区；提供分类、品牌与属性维护入口，SKU 对应独立价、图、库存和开关。按可售库存与可配置阈值预警，支持定时上下架和关联评价查看。
- 范围边界：不另建库存账或重做评价审核；不覆盖已预留数量，不默认启用预售。旧单规格可读。

## Capabilities

### New Capabilities

- `product-operations`：分区编辑、上下架与库存预警，见[行为与场景](specs/product-operations/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/products、/api/products/[id]、/api/categories、ProductVariant、VariantAttribute、Inventory、/api/admin/notifications。
- 直接前置：[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)、[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)、[B3 #66 price-market-sellable-units](../2026-12-31-price-market-sellable-units/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
