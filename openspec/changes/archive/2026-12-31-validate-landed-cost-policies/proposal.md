# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#90 核验税费关税保险与到手价](https://github.com/durunsong/yoyo_mall/issues/90) · `main` · F2（六期 · 物流、税费、售后与分析） · `YO-MARKETS-V1-F2`

## Why

市场已有 taxRate、dutyRate、dutyThreshold、insuranceRate 和报价有效期；切市场会使固定口径及静态费用文案失真。

## What Changes

- 提供带版本的税费、关税门槛、保险和有效期配置与试算；显式记录适用范围、计费基础、费用币种、舍入与来源。复用现有已确认公式，对新规则先核准再启用，报价与订单分项留档。
- 范围边界：不提供或推断法定税率，不改变既有含税/未税口径，不追溯重算历史。未确认配置不能以零代替。

## Capabilities

### New Capabilities

- `landed-cost-policy`：到手价分项与政策版本，见[行为与场景](specs/landed-cost-policy/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：MarketConfig、/admin/settings、src/lib/server/checkout-quote.ts、/api/orders/estimate、/api/orders、/account/orders/[id]、/shipping。
- 直接前置：[F1 #89 configure-shipping-lanes](../2026-12-31-configure-shipping-lanes/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
