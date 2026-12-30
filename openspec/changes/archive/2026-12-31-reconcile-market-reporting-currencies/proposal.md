# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#93 按市场核对原币与报表折算](https://github.com/durunsong/yoyo_mall/issues/93) · `main` · F5（六期 · 物流、税费、售后与分析） · `YO-MARKETS-V1-F5`

## Why

已有按原币核对实收、退款及净收的报表，不应跨币直接求和；新增管理折算视图。

## What Changes

- 保留原币明细，按订单市场、事件日期与指定时区分组；另选报表币种，显式记录获准的折算口径、汇率日期/版本和舍入。按收款、退款事件核对净收，支持下钻及同口径导出。
- 范围边界：仅供经营分析，不代替结算或法定账。交易调价、零售尾数不得用作报表汇率；无口径或历史率单列未折算。

## Capabilities

### New Capabilities

- `market-currency-reporting`：市场原币账与报表折算，见[行为与场景](specs/market-currency-reporting/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/dashboard、/admin/analytics、/api/admin/analytics、src/lib/server/commerce-report.ts、src/components/admin/commerce-panel.tsx。
- 直接前置：[B7 #70 freeze-market-checkout-prices](../2026-12-31-freeze-market-checkout-prices/proposal.md)、[B8 #71 automate-exchange-rate-updates](../2026-12-31-automate-exchange-rate-updates/proposal.md)、[F4 #92 manage-cross-border-returns](../2026-12-31-manage-cross-border-returns/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
