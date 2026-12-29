# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#22 恢复支付回跳和补付并保护新购物车](https://github.com/durunsong/yoyo_mall/issues/22) · `main` / E · `YO-SHOP-29a464d-20`

## Why

返回地址本地为 404；无 SDK 错误或接口成功就展示已付。补付旧单先覆盖当前车，支付后可能整车删除，普通成功后空车逻辑又推回 /cart。

## What Changes

- 普通支付和回跳均从服务端恢复订单并按真实状态展示，页面可刷新；支付中仅查单，失败保留输入和恢复入口。补付仅读订单快照，普通支付按本次购买行和数量清理一次；简化结算页重复浮动入口。保留 /checkout?orderId= 兼容，不修改渠道状态机。
- 让顾客离开支付页、完成渠道跳转或继续旧单后仍能恢复真实付款结果，不丢失后来加入的商品。
- 不包含：更改支付状态机、将客户端成功标志当作收款证据或重建待付单。

## Capabilities

### New Capabilities

- `payment-recovery`: 恢复支付回跳和补付并保护新购物车，详见[行为与场景](specs/payment-recovery/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/app/(shop)/checkout/page.tsx、/checkout/success 返回页、src/app/account/orders、src/components/layout/conditional-layout.tsx、src/app/api/cart、支付确认接口。
- 直接前置：[#5 stabilize-cart-synchronization](https://github.com/durunsong/yoyo_mall/blob/1de6146801f29986a23bd1183888e2be722ad750/openspec/changes/archive/2026-12-29-stabilize-cart-synchronization/proposal.md)、[#19 complete-order-history](../complete-order-history/proposal.md)、[#20 reconcile-payment-transitions](../reconcile-payment-transitions/proposal.md)。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
