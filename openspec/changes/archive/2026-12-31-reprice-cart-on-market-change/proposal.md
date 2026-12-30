# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#69 切换市场时重算购物车与优惠](https://github.com/durunsong/yoyo_mall/issues/69) · `main` · B6（二期 · 多市场定价与交易） · `YO-MARKETS-V1-B6`

## Why

购物车有游客合并和同币检查；券含门槛、固定额、百分比等，未表达跨市场金额适用性。

## What Changes

- 切换前服务端按目标市场逐行试算，列出差额、不可售行和失效优惠；确认再应用，保留 SKU 和数量。券显式限定市场与币种，金额门槛有币种依据才可用。旧券仅沿用可确认的旧口径。
- 范围边界：无转换依据不套用固定额；预览不占券、不扣库存，不自动删行。保持同一购物车单一交易币和原登录合并契约。

## Capabilities

### New Capabilities

- `cart-market-repricing`：购物车试算与优惠重验，见[行为与场景](specs/cart-market-repricing/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/cart、购物车抽屉、/api/cart、/api/cart/sync、/api/coupons/validate、src/lib/coupon.ts、src/lib/server/checkout-quote.ts。
- 直接前置：[B5 #68 align-market-catalog-prices](../2026-12-31-align-market-catalog-prices/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
