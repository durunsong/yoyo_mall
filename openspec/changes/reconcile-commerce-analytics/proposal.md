# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#25 按币种核对实收、退款与有效销量](https://github.com/durunsong/yoyo_mall/issues/25) · `main` / F · `YO-SHOP-29a464d-23`

## Why

当前以已送达订单总额作为营收，热门商品未按有效支付与订单状态限定，不同币种与部分退款无法清楚核对。

## What Changes

- 分开展示成交、实收、成功退款、净收及履约；同币种按对应事件日和明确时区汇总。销量排除无效订单，区分件数与订单数。保留原统计字段兼容或显式版本化，未核实历史数据单列，不自动换汇或重算历史财务记录。
- 让管理者区分成交、实际收款、成功退款与履约，按原币和事件日期核对净收、有效订单数及商品件数。
- 不包含：自动汇率转换、追溯改写历史账务或按退款金额猜测退货件数。

## Capabilities

### New Capabilities

- `commerce-analytics`: 按币种核对实收、退款与有效销量，详见[行为与场景](specs/commerce-analytics/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/app/api/admin/analytics/route.ts、src/app/admin/{analytics,dashboard}、Payment、OrderItem、退款记录。
- 直接前置：[#19 complete-order-history](../complete-order-history/proposal.md)、[#20 reconcile-payment-transitions](../reconcile-payment-transitions/proposal.md)、[#21 reconcile-refund-operations](../reconcile-refund-operations/proposal.md)。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
