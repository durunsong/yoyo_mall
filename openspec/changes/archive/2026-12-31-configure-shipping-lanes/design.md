# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#89 配置国际配送区域与运费试算](https://github.com/durunsong/yoyo_mall/issues/89) · `main` · F1（六期 · 物流、税费、售后与分析） · `YO-MARKETS-V1-F1`

## Context

已有配送区、承运代码、基础费、按重计费、免邮门槛、燃油和重量限制，需提供运营编辑和面向多币的试算。见[提案](proposal.md)及[行为契约](specs/market-shipping-rates/spec.md)。

- 入口与影响面：ShippingZone、MarketConfig、/admin/settings、src/lib/server/{order-shipping,checkout-quote,store-service}.ts、/shipping、/checkout。
- 直接前置：[B7 #70 freeze-market-checkout-prices](../2026-12-31-freeze-market-checkout-prices/proposal.md)、[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)、[A6 #62 localize-navigation-and-policies](../2026-12-31-localize-navigation-and-policies/proposal.md)。
- 已合入的复用基线：[snapshot-order-shipping-address](../../snapshot-order-shipping-address/proposal.md)（[#4](https://github.com/durunsong/yoyo_mall/issues/4)）、[confirm-checkout-quote](../../confirm-checkout-quote/proposal.md)（[#11](https://github.com/durunsong/yoyo_mall/issues/11)）、[enforce-order-fulfillment-actions](../../enforce-order-fulfillment-actions/proposal.md)（[#24](https://github.com/durunsong/yoyo_mall/issues/24)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 国际配送线路与试算。按市场和线路维护费用币种、时效、重量与阈值、地址要求、受限品类和启停。复用现有计价顺序，明确金额折算依据。后台试算、服务说明、结算和订单快照同源，政策需审核。

**Non-Goals:** 不假定可配送国家、实际运价、实名字段或承运合同。保留已有地址和报价；新规则只影响新确认。

## Decisions

1. 沿用 resolveMarket 与 selectShippingZone，按市场筛线路，统一校验目的地、限制、计价币、重量和时效。
2. 共用 priceBasket 的基础费、重量费、燃油与免邮顺序；将线路版本带入报价并保存确认快照，服务说明另验审批。
3. 无有效输入不能当免邮，因此缺计费依据时说明缺项，只对明确生效的免邮规则返回零。

## Risks / Trade-offs

- [无有效输入不能当免邮] → 以「缺必要重量、邮编、禁售品类或无线路时提交」验证：缺重量、地址不全、禁售或无可用线路有明确阻断，无静默免邮。
- [回归与权限] → 隔离库验证精度、币种、并发重放和历史读路径。写入按业务键幂等并在本地事务内复核；外部结果不明先对账再重试。异常停用新规则，保留旧单查付退与对账，不以代码回滚撤销外部资金动作。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

建立两条测试线路及不同重量商品，从后台试算后到 /checkout 改国家、邮编、重量和购物车金额，停用所选线路。

### Acceptance Criteria

1. 有效线路和每项运费与试算一致，免邮与限重上下界有用例；服务页不再展示失效费用承诺。
2. 缺重量、地址不全、禁售或无可用线路有明确阻断，无静默免邮。
3. 线路变化使旧报价需重确认；订单仍显示原线路和费用，失败可修正重试。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
