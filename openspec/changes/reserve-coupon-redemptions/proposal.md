# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#18 锁定优惠券名额并在变更后重新计价](https://github.com/durunsong/yoyo_mall/issues/18) · `main` / C · `YO-SHOP-29a464d-16`

## Why

下单事务前校验用量，付款后才累加；购物车保存固定优惠，改量或变运费后可能继续展示旧折扣。

## What Changes

- 报价只预览，建单事务内占用可用额度，确认收款核销，明确取消或超时才释放；一单一券只处置一次。保留当前券类型、门槛和历史核销记录，若实际运营采用其他名额规则须先确认后启用，不擅自恢复已退款券。
- 让购物车折扣随可用条件变化，并让最后一份优惠在建单、收款、取消和重复事件之间只归属一张订单。
- 不包含：变更现有券种或门槛、退款自动恢复券、擅自采用其他名额规则。

## Capabilities

### New Capabilities

- `coupon-redemptions`: 锁定优惠券名额并在变更后重新计价，详见[行为与场景](specs/coupon-redemptions/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/lib/coupon.ts、src/app/api/coupons/validate、src/app/api/orders、src/lib/payments/apply-stripe-transition.ts、src/store/cart-store.ts、Cart 和 Checkout。
- 直接前置：[#7 track-order-line-reservations](../track-order-line-reservations/proposal.md)、[#11 confirm-checkout-quote](../confirm-checkout-quote/proposal.md)。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
