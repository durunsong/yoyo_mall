# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#90 核验税费关税保险与到手价](https://github.com/durunsong/yoyo_mall/issues/90) · `main` · F2（六期 · 物流、税费、售后与分析） · `YO-MARKETS-V1-F2`

## Context

市场已有 taxRate、dutyRate、dutyThreshold、insuranceRate 和报价有效期；切市场会使固定口径及静态费用文案失真。见[提案](proposal.md)及[行为契约](specs/landed-cost-policy/spec.md)。

- 入口与影响面：MarketConfig、/admin/settings、src/lib/server/checkout-quote.ts、/api/orders/estimate、/api/orders、/account/orders/[id]、/shipping。
- 直接前置：[F1 #89 configure-shipping-lanes](../2026-12-31-configure-shipping-lanes/proposal.md)。
- 已合入的复用基线：[unify-payment-currency](../../unify-payment-currency/proposal.md)（[#3](https://github.com/durunsong/yoyo_mall/issues/3)）、[confirm-checkout-quote](../../confirm-checkout-quote/proposal.md)（[#11](https://github.com/durunsong/yoyo_mall/issues/11)）、[reserve-coupon-redemptions](../../reserve-coupon-redemptions/proposal.md)（[#18](https://github.com/durunsong/yoyo_mall/issues/18)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 到手价分项与政策版本。提供带版本的税费、关税门槛、保险和有效期配置与试算；显式记录适用范围、计费基础、费用币种、舍入与来源。复用现有已确认公式，对新规则先核准再启用，报价与订单分项留档。

**Non-Goals:** 不提供或推断法定税率，不改变既有含税/未税口径，不追溯重算历史。未确认配置不能以零代替。

## Decisions

1. 沿用 pricePolicy 和 priceBasket 的已确认计费基础；显式区分批准的零值与缺失，逐项记录来源、币种、精度及版本。
2. 复用现有商品小计计税、关税门槛及保险计算与券扣减次序，测门槛相等和两侧；将版本、有效期及分项纳入重验。
3. 把缺省值当零会少收，因此无批准依据或不符合最小单位时拒绝新报价，不追溯旧单。

## Risks / Trade-offs

- [把缺省值当零会少收] → 以「分别提交批准零值、缺配置、非法精度及过期报价」验证：显式零与缺失分开；无依据、非法精度或已过期报价阻止建单，未占库存或券。
- [回归与权限] → 隔离库验证精度、币种、并发重放和历史读路径。写入按业务键幂等并在本地事务内复核；外部结果不明先对账再重试。异常停用新规则，保留旧单查付退与对账，不以代码回滚撤销外部资金动作。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

准备明确零税、非零税和缺配置样本，带券在关税门槛前后试算，跨币切换并在建单前变更策略版本。

### Acceptance Criteria

1. 按批准样例逐项复算，后台、结算、订单和支付合计按最小单位一致。
2. 显式零与缺失分开；无依据、非法精度或已过期报价阻止建单，未占库存或券。
3. 策略变更须重确认；既有订单、退款上限和已审核说明不会被静默改写。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
