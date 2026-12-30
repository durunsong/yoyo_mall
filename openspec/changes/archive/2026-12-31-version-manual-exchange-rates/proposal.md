# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#65 维护可追溯的手动汇率与舍入](https://github.com/durunsong/yoyo_mall/issues/65) · `main` · B2（二期 · 多市场定价与交易） · `YO-MARKETS-V1-B2`

## Why

已有货币对、正反向读取和格式化；转换工具缺率可返回原数字，默认两位精度不能直接用于交易。

## What Changes

- 按明确方向和生效区间保存手动汇率、来源、版本、更新时间、调价比例、精度与可选尾数策略。用十进制复算，记录调价与舍入顺序；原币恒等，交易换算缺率直接返回不可报价原因。
- 范围边界：首个可用版本不依赖外部源；不得沿用无时间依据的历史率直接报价。报表与交易策略分开，不改渠道最小单位约定。

## Capabilities

### New Capabilities

- `exchange-rate-policy`：汇率版本与币种精度，见[行为与场景](specs/exchange-rate-policy/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：新增后台汇率管理；CurrencyRate、src/lib/{currency,server/currency}.ts、src/lib/stripe.ts。
- 直接前置：[B1 #64 configure-sales-markets](../2026-12-31-configure-sales-markets/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
