# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#23 在取消或超时后安全释放预留](https://github.com/durunsong/yoyo_mall/issues/23) · `main` / E · `YO-SHOP-29a464d-21`

## Why

建单即预留，直接改取消状态不能保证释放。仓库内未见处理长期待支付单的完整任务。

## What Changes

- 提供取消与超时共用的幂等处置及可复跑入口。先核对渠道并确认不会继续收款，再用条件事务取消并释放本单库存和优惠；失败保留待核对记录和重试。超时值按确认配置，不假定部署调度、不启用生产任务、不批量取消旧单。
- 让人工取消和超时扫描在确认不会继续收款后安全释放本单资源，付款竞态和执行中断都能追查。
- 不包含：自行指定超时值、配置生产调度、批量处理历史旧单。
- **BREAKING**：两条通用订单写路径都不能再直接写取消终态；兼容调用须经过相同的收款核对及释放流程。

## Capabilities

### New Capabilities

- `order-reservation-release`: 在取消或超时后安全释放预留，详见[行为与场景](specs/order-reservation-release/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/app/api/admin/orders/[id]、src/app/api/orders/[id]、src/lib/payments、Order、Inventory 和优惠占用记录、超时处理入口。
- 直接前置：[#7 track-order-line-reservations](../track-order-line-reservations/proposal.md)、[#18 reserve-coupon-redemptions](../reserve-coupon-redemptions/proposal.md)、[#20 reconcile-payment-transitions](../reconcile-payment-transitions/proposal.md)。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
