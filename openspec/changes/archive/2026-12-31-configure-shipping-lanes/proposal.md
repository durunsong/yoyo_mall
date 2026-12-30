# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#89 配置国际配送区域与运费试算](https://github.com/durunsong/yoyo_mall/issues/89) · `main` · F1（六期 · 物流、税费、售后与分析） · `YO-MARKETS-V1-F1`

## Why

已有配送区、承运代码、基础费、按重计费、免邮门槛、燃油和重量限制，需提供运营编辑和面向多币的试算。

## What Changes

- 按市场和线路维护费用币种、时效、重量与阈值、地址要求、受限品类和启停。复用现有计价顺序，明确金额折算依据。后台试算、服务说明、结算和订单快照同源，政策需审核。
- 范围边界：不假定可配送国家、实际运价、实名字段或承运合同。保留已有地址和报价；新规则只影响新确认。

## Capabilities

### New Capabilities

- `market-shipping-rates`：国际配送线路与试算，见[行为与场景](specs/market-shipping-rates/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：ShippingZone、MarketConfig、/admin/settings、src/lib/server/{order-shipping,checkout-quote,store-service}.ts、/shipping、/checkout。
- 直接前置：[B7 #70 freeze-market-checkout-prices](../2026-12-31-freeze-market-checkout-prices/proposal.md)、[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)、[A6 #62 localize-navigation-and-policies](../2026-12-31-localize-navigation-and-policies/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
