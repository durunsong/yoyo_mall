# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#82 按市场提供搜索联想和零结果推荐](https://github.com/durunsong/yoyo_mall/issues/82) · `main` · E1（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E1`

## Why

双语检索与人工热搜不能覆盖前缀、同义词组和零结果运营。

## What Changes

- 基于现有 PostgreSQL 配置市场热词、语言同义词、关键词关联商品/分类及零结果推荐；联想支持前缀和键盘选择。保留精确 SKU 优先，相关性、价格、销量、上架时间排序使用可核验数据与稳定次序。
- 范围边界：不接外部搜索服务或个性画像；推荐区不能伪造命中数量，销量沿用已核实有效销量。

## Capabilities

### New Capabilities

- `market-search-suggestions`：市场联想与零结果推荐，见[行为与场景](specs/market-search-suggestions/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin 搜索管理、/products、src/components/{layout/shadcn-header,products/product-search}.tsx、src/lib/server/products.ts。
- 直接前置：[A4 #60 configure-localized-search-prompts](../2026-12-31-configure-localized-search-prompts/proposal.md)、[B5 #68 align-market-catalog-prices](../2026-12-31-align-market-catalog-prices/proposal.md)、[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
