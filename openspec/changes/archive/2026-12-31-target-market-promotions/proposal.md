# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#86 按市场投放优惠券和促销活动](https://github.com/durunsong/yoyo_mall/issues/86) · `main` · E5（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E5`

## Why

已有优惠券与占用核销、优惠页和装修投放，缺少统一市场、时间、双语活动及适用范围编辑。

## What Changes

- 维护活动、优惠券、标题、说明和标签，绑定市场、币种、有效期、目标商品及已支持的优惠类型。前台活动、预览、用券和下单使用同一资格校验；展示不可用原因与明确时区。
- 范围边界：沿用已有一单一券和核销释放规则，不擅定叠加、返券或另建优惠账；旧券保留原适用范围。

## Capabilities

### New Capabilities

- `market-promotion-eligibility`：活动与用券资格一致性，见[行为与场景](specs/market-promotion-eligibility/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：新增营销中心；Coupon、CouponRedemption、/deals、/api/coupons/validate、/api/orders/estimate、src/lib/payments/coupon-holds.ts。
- 直接前置：[B7 #70 freeze-market-checkout-prices](../2026-12-31-freeze-market-checkout-prices/proposal.md)、[C3 #74 schedule-market-home-releases](../2026-12-31-schedule-market-home-releases/proposal.md)、[D1 #79 track-translation-coverage](../2026-12-31-track-translation-coverage/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
