# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#70 锁定市场报价并按原币收退](https://github.com/durunsong/yoyo_mall/issues/70) · `main` · B7（二期 · 多市场定价与交易） · `YO-MARKETS-V1-B7`

## Why

priceBasket 校验商品原币等于市场币；已有报价指纹、事务建单、库存券预留、支付确认和退款流水。

## What Changes

- 用服务端验证的市场价取代原币直接比较，继续拒绝不匹配。联动地址、配送、券、税费、关税和保险，同币列示并冻结市场、SKU 价格来源、必要汇率/策略版本、金额和交易币。报价变更需确认；建单事务复核并沿用支付、补付、退款原币与幂等。
- 范围边界：不接受客户端金额，不改历史快照或已有预留释放规则，不加支付渠道。部分组合费用没有同币依据时不报价。

## Capabilities

### New Capabilities

- `market-order-settlement`：原币报价、收款与退款闭环，见[行为与场景](specs/market-order-settlement/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/checkout、/api/orders/estimate、/api/orders、/api/payments/stripe/{create-intent,confirm,webhook,result}、/api/admin/orders/[id]/refund、src/lib/server/checkout-quote.ts、OrderItem。
- 直接前置：[B6 #69 reprice-cart-on-market-change](../2026-12-31-reprice-cart-on-market-change/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
