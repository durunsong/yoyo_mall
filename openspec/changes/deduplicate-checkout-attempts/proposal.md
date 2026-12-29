# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#17 让重复提交只生成一张有效订单](https://github.com/durunsong/yoyo_mall/issues/17) · `main` / C · `YO-SHOP-29a464d-15`

## Why

前端忙碌标志只能挡住部分重复点击；已有按订单创建支付的幂等键，不能合并两个不同订单号。

## What Changes

- 按用户和本次已确认报价标识一次结算尝试，事务内唯一建单并预留；相同尝试返回原结果，内容改变必须重新确认。复用既有渠道幂等键并保证本地同一流水只登记一次。存量重复先只读核查，保留老单继续付款，不自动合并或删除。
- 让一次已确认的购买意图在并发、重发和渠道响应丢失时仍只对应一张订单、一组预留与一笔有效支付。
- 不包含：批量合并历史重复订单、删除旧流水或限制合法复购。
- **BREAKING**：新建单须复用本次确认标识；不能识别尝试时要求重新确认，不静默生成第二张单。历史单补付不强制回填标识。

## Capabilities

### New Capabilities

- `checkout-attempt`: 让重复提交只生成一张有效订单，详见[行为与场景](specs/checkout-attempt/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/app/(shop)/checkout/page.tsx、src/app/api/orders/route.ts、src/app/api/payments/stripe/create-intent/route.ts、prisma/schema.prisma。
- 直接前置：[#7 track-order-line-reservations](../track-order-line-reservations/proposal.md)、[#11 confirm-checkout-quote](../confirm-checkout-quote/proposal.md)。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
