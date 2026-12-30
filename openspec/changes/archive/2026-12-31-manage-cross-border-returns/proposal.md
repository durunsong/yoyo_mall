# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#92 跟踪退换申请与原币退款](https://github.com/durunsong/yoyo_mall/issues/92) · `main` · F4（六期 · 物流、税费、售后与分析） · `YO-MARKETS-V1-F4`

## Why

已支持人工售后入口及原币退款，但跨市场顾客还需要能跟踪申请、审核和处理结果。

## What Changes

- 按有效已审政策展示适用条件，订单行关联申请、原因、数量、审核结论、退件信息和进度。退货、换货与退款分开记录；退款复用原操作编号、在途余额和对账。政策不明转人工，不代定时限与费用。
- 范围边界：保留旧联系渠道及旧退款，申请不等于退款成功；不自动回库存、退券、换汇或生成未经批准的替换订单。

## Capabilities

### New Capabilities

- `order-line-aftercare`：订单行退换与原币退款，见[行为与场景](specs/order-line-aftercare/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/returns、/contact、/account/orders/[id]、/admin/orders/[id]、/api/admin/orders/[id]/refund、RefundOperation、OrderAction。
- 直接前置：[F3 #91 track-cross-border-shipments](../2026-12-31-track-cross-border-shipments/proposal.md)、[F2 #90 validate-landed-cost-policies](../2026-12-31-validate-landed-cost-policies/proposal.md)、[C7 #78 audit-admin-operations](../2026-12-31-audit-admin-operations/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
