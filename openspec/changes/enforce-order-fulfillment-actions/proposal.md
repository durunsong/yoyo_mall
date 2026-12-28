# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#24 用可追溯的发货与售后动作替代手改状态](https://github.com/durunsong/yoyo_mall/issues/24) · `main` / F · `YO-SHOP-29a464d-22`

## Why

后台下拉可以直接标已发货或已退款，通用更新与真实退款、运单和库存没有完整联动。顾客端已有物流记录展示。

## What Changes

- 按当前订单和支付状态开放备货、登记发货、查看物流、取消、发起退款及人工售后入口；各写入路径共用状态约束。调用已完成的取消、退款流程；保存承运商、跟踪号、时间、操作人、原因和结果。旧单可读，不伪造运单、不引入自动承运或独立工单平台。
- 让运营通过受约束的备货、发货和售后动作处理订单，顾客可核对运单、联系支持并获得真实的处理结果。
- 不包含：自动承运、独立工单系统、伪造历史物流或绕过资金操作。
- **BREAKING**：通用状态修改不再允许绕过运单、取消和退款动作；后台列表与详情同步切换，旧单查询不受影响。

## Capabilities

### New Capabilities

- `order-fulfillment`: 用可追溯的发货与售后动作替代手改状态，详见[行为与场景](specs/order-fulfillment/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/app/admin/orders、src/app/api/admin/orders、src/app/api/orders/[id]、src/app/account/orders/[id]、Shipment、现有通知模块。
- 直接前置：[#4 snapshot-order-shipping-address](../snapshot-order-shipping-address/proposal.md)、[#19 complete-order-history](../complete-order-history/proposal.md)、[#21 reconcile-refund-operations](../reconcile-refund-operations/proposal.md)、[#23 release-cancelled-order-reservations](../release-cancelled-order-reservations/proposal.md)。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
