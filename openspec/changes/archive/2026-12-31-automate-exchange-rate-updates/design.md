# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#71 自动更新汇率并支持人工接管](https://github.com/durunsong/yoyo_mall/issues/71) · `main` · B8（二期 · 多市场定价与交易） · `YO-MARKETS-V1-B8`

## Context

仅有货币对读写基础；独立维护多币种需要可审计的自动更新与失败恢复。见[提案](proposal.md)及[行为契约](specs/exchange-rate-refresh/spec.md)。

- 入口与影响面：后台汇率管理、CurrencyRate、src/lib/server/currency.ts、新增可重跑更新任务。
- 直接前置：[B2 #65 version-manual-exchange-rates](../2026-12-31-version-manual-exchange-rates/proposal.md)。
- 已合入的复用基线：[unify-payment-currency](../../unify-payment-currency/proposal.md)（[#3](https://github.com/durunsong/yoyo_mall/issues/3)）、[reconcile-commerce-analytics](../../reconcile-commerce-analytics/proposal.md)（[#25](https://github.com/durunsong/yoyo_mall/issues/25)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 自动率更新与人工接管。在手动版之上增加可选数据源适配、启用开关、频率/有效期、上次成功时间和失败提醒。相同来源、币对与时点去重，校验再发布；人工锁定优先，解锁后显式恢复自动。

**Non-Goals:** 不指定供应商、生产调度或实际密钥；使用可控数据源验收，未授权保持关闭，不能把过期值续为有效。

## Decisions

1. 将可选源接到 B2 入库校验，按来源、货币对、时点去重并持久化最近成功与失败原因。
2. 提交新版本前再检查启用、人工锁、时间顺序和有效期；支持显式解锁、补跑与后台提醒。
3. 迟到任务可能覆盖人工改价，因此任务读取后和写入前都核对当前版本，失败不延长旧率寿命。

## Risks / Trade-offs

- [迟到任务可能覆盖人工改价] → 以「模拟异常数据与超时直到过期，再恢复有效数据源」验证：异常响应不污染有效版本，超期无指定价停止报价，重试恢复有记录。
- [回归与权限] → 隔离库验证精度、币种、并发重放和历史读路径。写入按业务键幂等并在本地事务内复核；外部结果不明先对账再重试。异常停用新规则，保留旧单查付退与对账，不以代码回滚撤销外部资金动作。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

后台启用模拟源，按时点推送新值、同批重放、晚到旧值和超时，人工覆盖后再执行自动任务。

### Acceptance Criteria

1. 同批只落一次，新旧顺序正确，手工锁定不被覆盖；页面显示来源和更新时间。
2. 异常响应不污染有效版本，超期无指定价停止报价，重试恢复有记录。
3. 停用后无外部调用，历史快照不变；正式供应商未接通单列，不以模拟结果声称已上线。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
