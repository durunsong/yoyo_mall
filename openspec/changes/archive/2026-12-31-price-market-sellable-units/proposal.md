# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#66 按商品和规格制定市场售价](https://github.com/durunsong/yoyo_mall/issues/66) · `main` · B3（二期 · 多市场定价与交易） · `YO-MARKETS-V1-B3`

## Why

商品有原币标价，规格有自己的价格和划线价，缺少按市场与币种覆盖的价目。

## What Changes

- 商品及 SKU 可配置独立市场售价与划线价、销售开关和来源预览。以实际售卖单元解析：匹配的指定价优先，否则由有效汇率换算该单元基础价；同币可直接用原价。明确展示继承来源，不把父价误套不同价规格。
- 范围边界：不改库存、原价或已成交金额，不自动生成促销；旧商品无价目继续原币售卖。

## Capabilities

### New Capabilities

- `market-price-lists`：市场价目与指定价优先级，见[行为与场景](specs/market-price-lists/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/products、/api/products、/api/products/[id]、Product、ProductVariant、src/lib/server/{products,variants}.ts。
- 直接前置：[B2 #65 version-manual-exchange-rates](../2026-12-31-version-manual-exchange-rates/proposal.md)、[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
