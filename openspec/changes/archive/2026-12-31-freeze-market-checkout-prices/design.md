# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#70 锁定市场报价并按原币收退](https://github.com/durunsong/yoyo_mall/issues/70) · `main` · B7（二期 · 多市场定价与交易） · `YO-MARKETS-V1-B7`

## Context

priceBasket 校验商品原币等于市场币；已有报价指纹、事务建单、库存券预留、支付确认和退款流水。见[提案](proposal.md)及[行为契约](specs/market-order-settlement/spec.md)。

- 入口与影响面：/checkout、/api/orders/estimate、/api/orders、/api/payments/stripe/{create-intent,confirm,webhook,result}、/api/admin/orders/[id]/refund、src/lib/server/checkout-quote.ts、OrderItem。
- 直接前置：[B6 #69 reprice-cart-on-market-change](../2026-12-31-reprice-cart-on-market-change/proposal.md)。
- 已合入的复用基线：[unify-payment-currency](../../unify-payment-currency/proposal.md)（[#3](https://github.com/durunsong/yoyo_mall/issues/3)）、[snapshot-order-shipping-address](../../snapshot-order-shipping-address/proposal.md)（[#4](https://github.com/durunsong/yoyo_mall/issues/4)）、[track-order-line-reservations](../../track-order-line-reservations/proposal.md)（[#7](https://github.com/durunsong/yoyo_mall/issues/7)）、[confirm-checkout-quote](../../confirm-checkout-quote/proposal.md)（[#11](https://github.com/durunsong/yoyo_mall/issues/11)）、[deduplicate-checkout-attempts](../../deduplicate-checkout-attempts/proposal.md)（[#17](https://github.com/durunsong/yoyo_mall/issues/17)）、[reserve-coupon-redemptions](../../reserve-coupon-redemptions/proposal.md)（[#18](https://github.com/durunsong/yoyo_mall/issues/18)）、[reconcile-payment-transitions](../../reconcile-payment-transitions/proposal.md)（[#20](https://github.com/durunsong/yoyo_mall/issues/20)）、[reconcile-refund-operations](../../reconcile-refund-operations/proposal.md)（[#21](https://github.com/durunsong/yoyo_mall/issues/21)）、[recover-checkout-payment-results](../../recover-checkout-payment-results/proposal.md)（[#22](https://github.com/durunsong/yoyo_mall/issues/22)）、[release-cancelled-order-reservations](../../release-cancelled-order-reservations/proposal.md)（[#23](https://github.com/durunsong/yoyo_mall/issues/23)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 原币报价、收款与退款闭环。用服务端验证的市场价取代原币直接比较，继续拒绝不匹配。联动地址、配送、券、税费、关税和保险，同币列示并冻结市场、SKU 价格来源、必要汇率/策略版本、金额和交易币。报价变更需确认；建单事务复核并沿用支付、补付、退款原币与幂等。

**Non-Goals:** 不接受客户端金额，不改历史快照或已有预留释放规则，不加支付渠道。部分组合费用没有同币依据时不报价。

## Decisions

1. 在 priceBasket 引用 B3 的实际单元报价；把市场、币种、价源、费项及版本纳入 reviewQuote 和订单行快照。
2. 事务内重验报价及请求键，原子落单、占库存和券；支付与退款按订单币及最小单位校验，同操作号先查后补。
3. 只校验总价无法识别同数异币，因此回调逐笔比对币种金额及业务对象，未知结果先对账，不盲目重发。

## Risks / Trade-offs

- [只校验总价无法识别同数异币] → 以「比对建单、收款与回调，注入错误币种或超时」验证：详情、收款请求、回调和账本金额币种一致；异常币种不推进，超时可核查原流水。
- [回归与权限] → 隔离库验证精度、币种、并发重放和历史读路径。写入按业务键幂等并在本地事务内复核；外部结果不明先对账再重试。异常停用新规则，保留旧单查付退与对账，不以代码回滚撤销外部资金动作。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

登录带券购物车选择有运区的测试地址，获取报价后改汇率或国家，提交旧报价；重新确认、并发提交、测试支付回跳及重复通知，再部分退和全退。

### Acceptance Criteria

1. 旧报价失效不留订单、券、库存副作用；重试同一已确认报价仅一单一次预留。
2. 详情、收款请求、回调和账本金额币种一致；异常币种不推进，超时可核查原流水。
3. 改价、换语言和换市场后补付仍用原单；退款累计不超实收，重复回调不二次入账；缺配置仅暂停新交易。
4. 同一测试市场允许两币且费用依据齐全，仅换备选币后重报并支付；订单、支付、回调、部分退款和退清均为该交易币。撤销备选币后拒绝用旧报价新建单，存量订单仍按原币查付退。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
