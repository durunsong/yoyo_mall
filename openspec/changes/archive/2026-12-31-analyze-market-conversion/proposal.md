# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#94 分析市场转化商品和经营异常](https://github.com/durunsong/yoyo_mall/issues/94) · `main` · F6（六期 · 物流、税费、售后与分析） · `YO-MARKETS-V1-F6`

## Why

已有曝光到支付退款事件和原币汇总，需按市场、语言与来源定位商品表现、搜索损失和转化异常。

## What Changes

- 扩展语言及来源维度，联动市场、商品、设备、活动、时间与币种筛选。说明各指标事件、去重键和分母；展示缺价、无可配送线路、零结果和待处理售后等可追溯异常并可跳转。
- 范围边界：不做广告归因，不把访问量当订单；遵守现有跟踪开关和拒绝偏好。缺失维度单列，访问统计不作为资金凭证。

## Capabilities

### New Capabilities

- `market-performance-analysis`：市场漏斗、异常与下钻，见[行为与场景](specs/market-performance-analysis/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/dashboard、/admin/analytics、/api/shopping-events、src/lib/server/{funnel,commerce-report}.ts、ShoppingEvent。
- 直接前置：[E2 #83 measure-search-outcomes](../2026-12-31-measure-search-outcomes/proposal.md)、[E7 #88 deliver-reviewed-market-email](../2026-12-31-deliver-reviewed-market-email/proposal.md)、[F5 #93 reconcile-market-reporting-currencies](../2026-12-31-reconcile-market-reporting-currencies/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
