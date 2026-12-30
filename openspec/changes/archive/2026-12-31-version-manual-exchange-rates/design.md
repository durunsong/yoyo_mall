# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#65 维护可追溯的手动汇率与舍入](https://github.com/durunsong/yoyo_mall/issues/65) · `main` · B2（二期 · 多市场定价与交易） · `YO-MARKETS-V1-B2`

## Context

已有货币对、正反向读取和格式化；转换工具缺率可返回原数字，默认两位精度不能直接用于交易。见[提案](proposal.md)及[行为契约](specs/exchange-rate-policy/spec.md)。

- 入口与影响面：新增后台汇率管理；CurrencyRate、src/lib/{currency,server/currency}.ts、src/lib/stripe.ts。
- 直接前置：[B1 #64 configure-sales-markets](../2026-12-31-configure-sales-markets/proposal.md)。
- 已合入的复用基线：[unify-payment-currency](../../unify-payment-currency/proposal.md)（[#3](https://github.com/durunsong/yoyo_mall/issues/3)）、[reconcile-commerce-analytics](../../reconcile-commerce-analytics/proposal.md)（[#25](https://github.com/durunsong/yoyo_mall/issues/25)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 汇率版本与币种精度。按明确方向和生效区间保存手动汇率、来源、版本、更新时间、调价比例、精度与可选尾数策略。用十进制复算，记录调价与舍入顺序；原币恒等，交易换算缺率直接返回不可报价原因。

**Non-Goals:** 首个可用版本不依赖外部源；不得沿用无时间依据的历史率直接报价。报表与交易策略分开，不改渠道最小单位约定。

## Decisions

1. 保留 CurrencyRate 的货币对能力，另存有方向、有效区间、来源和策略的版本，写入时比较旧版本。
2. 交易路径改用 Decimal 及明确的不可报价结果；依获准顺序执行换算、调价和尾数，校验渠道最小单位，逆向取值记录依据。
3. convertCurrencyAmount 缺率返回原数会误标金额，因此交易入口不得使用该兜底，策略未核准不开放。

## Risks / Trade-offs

- [convertCurrencyAmount 缺率返回原数会误标金额] → 以「分别给出零、负、冲突方向、过期和空货币对」验证：零、负、方向冲突、过期和缺率不能得到新交易价；不允许只换符号。
- [回归与权限] → 隔离库验证精度、币种、并发重放和历史读路径。写入按业务键幂等并在本地事务内复核；外部结果不明先对账再重试。异常停用新规则，保留旧单查付退与对账，不以代码回滚撤销外部资金动作。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

测试 USD 100，手动设置 1 USD=7.20 CNY，无调价/尾数；试算、更新版本、令旧率过期，并验证 JPY 和逆向场景。

### Acceptance Criteria

1. 示例得到 CNY 720.00；JPY 不出现小数，配置尾数与精度冲突时拒绝。
2. 零、负、方向冲突、过期和缺率不能得到新交易价；不允许只换符号。
3. 旧版本可追溯，恢复策略生成新版本；并发编辑不丢更新，旧单未变化。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
