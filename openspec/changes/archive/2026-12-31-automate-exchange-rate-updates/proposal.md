# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#71 自动更新汇率并支持人工接管](https://github.com/durunsong/yoyo_mall/issues/71) · `main` · B8（二期 · 多市场定价与交易） · `YO-MARKETS-V1-B8`

## Why

仅有货币对读写基础；独立维护多币种需要可审计的自动更新与失败恢复。

## What Changes

- 在手动版之上增加可选数据源适配、启用开关、频率/有效期、上次成功时间和失败提醒。相同来源、币对与时点去重，校验再发布；人工锁定优先，解锁后显式恢复自动。
- 范围边界：不指定供应商、生产调度或实际密钥；使用可控数据源验收，未授权保持关闭，不能把过期值续为有效。

## Capabilities

### New Capabilities

- `exchange-rate-refresh`：自动率更新与人工接管，见[行为与场景](specs/exchange-rate-refresh/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：后台汇率管理、CurrencyRate、src/lib/server/currency.ts、新增可重跑更新任务。
- 直接前置：[B2 #65 version-manual-exchange-rates](../2026-12-31-version-manual-exchange-rates/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
