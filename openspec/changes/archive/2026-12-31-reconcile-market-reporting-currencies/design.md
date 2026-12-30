# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#93 按市场核对原币与报表折算](https://github.com/durunsong/yoyo_mall/issues/93) · `main` · F5（六期 · 物流、税费、售后与分析） · `YO-MARKETS-V1-F5`

## Context

已有按原币核对实收、退款及净收的报表，不应跨币直接求和；新增管理折算视图。见[提案](proposal.md)及[行为契约](specs/market-currency-reporting/spec.md)。

- 入口与影响面：/admin/dashboard、/admin/analytics、/api/admin/analytics、src/lib/server/commerce-report.ts、src/components/admin/commerce-panel.tsx。
- 直接前置：[B7 #70 freeze-market-checkout-prices](../2026-12-31-freeze-market-checkout-prices/proposal.md)、[B8 #71 automate-exchange-rate-updates](../2026-12-31-automate-exchange-rate-updates/proposal.md)、[F4 #92 manage-cross-border-returns](../2026-12-31-manage-cross-border-returns/proposal.md)。
- 已合入的复用基线：[unify-payment-currency](../../unify-payment-currency/proposal.md)（[#3](https://github.com/durunsong/yoyo_mall/issues/3)）、[reconcile-refund-operations](../../reconcile-refund-operations/proposal.md)（[#21](https://github.com/durunsong/yoyo_mall/issues/21)）、[reconcile-commerce-analytics](../../reconcile-commerce-analytics/proposal.md)（[#25](https://github.com/durunsong/yoyo_mall/issues/25)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 市场原币账与报表折算。保留原币明细，按订单市场、事件日期与指定时区分组；另选报表币种，显式记录获准的折算口径、汇率日期/版本和舍入。按收款、退款事件核对净收，支持下钻及同口径导出。

**Non-Goals:** 仅供经营分析，不代替结算或法定账。交易调价、零售尾数不得用作报表汇率；无口径或历史率单列未折算。

## Decisions

1. 在 commerceReport 以订单市场和事件发生日按选定时区分组，对成功收款与退款各自去重，原币独立汇总。
2. 为获准报表口径记录事件、报表币、历史率版本、日期及舍入；明细、总计和导出使用相同覆盖范围。
3. 用当前零售率重算会改变历史净额，因此缺依据金额按原币单列，不并入已覆盖折算合计。

## Risks / Trade-offs

- [用当前零售率重算会改变历史净额] → 以「按固定历史率导出，修改当前率并加入缺率旧单」验证：按固定历史率可复算报表币金额；换当前率不改变冻结记录，缺率显示未覆盖金额而非零。
- [回归与权限] → 隔离库验证精度、币种、并发重放和历史读路径。写入按业务键幂等并在本地事务内复核；外部结果不明先对账再重试。异常停用新规则，保留旧单查付退与对账，不以代码回滚撤销外部资金动作。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

准备不同市场两币收款、跨日部分退、重复通知、在途退款及缺率旧单；按日和币种切换后导出，更新当前汇率再复查。

### Acceptance Criteria

1. 原币分组和旧报表逐笔一致，成功退款只计一次，在途不冲减。
2. 按固定历史率可复算报表币金额；换当前率不改变冻结记录，缺率显示未覆盖金额而非零。
3. 列表、汇总、导出在同一时区一致，旧无市场记录单列，切报表币不改变订单。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
