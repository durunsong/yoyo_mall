# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#91 让跨境包裹进度可追踪](https://github.com/durunsong/yoyo_mall/issues/91) · `main` · F3（六期 · 物流、税费、售后与分析） · `YO-MARKETS-V1-F3`

## Why

旧流程能登记发货、承运商和跟踪号，需按市场对接线路信息、进度和多语言异常通知。

## What Changes

- 沿用真实发货动作，按线路维护允许的承运商、追踪链接、时效和本地化展示。记录可核验的进度来源、事件时间与异常，处理重复和乱序；无外部源允许授权人工更新并标明来源。
- 范围边界：不自动购买面单或虚构轨迹，不更改付款状态；未知物流不自动判送达，旧无轨迹订单保留原单号。

## Capabilities

### New Capabilities

- `shipment-progress`：物流事件与异常通知，见[行为与场景](specs/shipment-progress/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/orders/[id]、/api/admin/orders/[id]、Shipment、OrderAction、src/lib/server/fulfillment.ts、/account/orders/[id]。
- 直接前置：[F1 #89 configure-shipping-lanes](../2026-12-31-configure-shipping-lanes/proposal.md)、[A7 #63 localize-order-communications](../2026-12-31-localize-order-communications/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
