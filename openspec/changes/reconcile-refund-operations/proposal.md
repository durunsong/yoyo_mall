# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#21 按独立退款操作核对部分退款与全退](https://github.com/durunsong/yoyo_mall/issues/21) · `main` / D · `YO-SHOP-29a464d-19`

## Why

现有键按支付与金额组合，同额的两次独立退款难区分；响应累加与回调覆盖可能不一致。后台依靠输入弹框。

## What Changes

- 先持久化唯一退款业务编号，同次重试复用；按渠道退款 ID 去重，待处理占用可退额但不算成功，失败释放。事务内校验余额、更新累计与全退状态，保留历史退款可核对来源。界面展示币种、已退、在途、剩余及确认；不自动退货入库。
- 让运营区分新退款与同笔重试，按原币核对成功、在途和剩余金额，避免并发或通知顺序改变可退额。
- 不包含：自动退货入库、直接手改退款终态或自动重做未知结果的资金操作。
- **BREAKING**：发起退款需标识独立操作。旧式仅凭金额的请求不能被当成新退款自动执行；后台与接口配套切换，保留历史退款查询。

## Capabilities

### New Capabilities

- `refund-operations`: 按独立退款操作核对部分退款与全退，详见[行为与场景](specs/refund-operations/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/app/admin/orders/[id]/page.tsx、src/app/api/admin/orders/[id]/refund、src/lib/payments/refund.ts、src/lib/stripe.ts、支付 webhook、Payment。
- 直接前置：[#3 unify-payment-currency](../unify-payment-currency/proposal.md)、[#17 deduplicate-checkout-attempts](../deduplicate-checkout-attempts/proposal.md)。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
