# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#20 确保支付重试和回调以落库结果为准](https://github.com/durunsong/yoyo_mall/issues/20) · `main` / D · `YO-SHOP-29a464d-18`

## Why

一次失败可导致取消；状态条件未命中时仍可能返回目标状态。确认接口处理成功不等于支付完成。

## What Changes

- 区分可重试、处理中、成功和明确取消；确认与 webhook 复用事务，按实际落库结果响应。金额币种核对后才按订单推进，库存、用券与支付原子处理，重放不重复。保留历史终态和现有响应字段，晚到成功与已释放预留冲突记录待核对，不直接发货或自动另扣。
- 让顾客看到的付款结果与实际持久化记录一致，并让库存、优惠和订单在重复通知下只发生一次有效变化。
- 不包含：自动再次扣款、冲突订单自动发货、覆盖历史终态。

## Capabilities

### New Capabilities

- `payment-transitions`: 确保支付重试和回调以落库结果为准，详见[行为与场景](specs/payment-transitions/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/lib/payments/{stripe-transition,apply-stripe-transition}.ts、src/app/api/payments/stripe/{confirm,webhook}、相关支付测试。
- 直接前置：[#17 deduplicate-checkout-attempts](../deduplicate-checkout-attempts/proposal.md)、[#18 reserve-coupon-redemptions](../reserve-coupon-redemptions/proposal.md)。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
