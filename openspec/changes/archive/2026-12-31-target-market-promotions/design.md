# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#86 按市场投放优惠券和促销活动](https://github.com/durunsong/yoyo_mall/issues/86) · `main` · E5（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E5`

## Context

已有优惠券与占用核销、优惠页和装修投放，缺少统一市场、时间、双语活动及适用范围编辑。见[提案](proposal.md)及[行为契约](specs/market-promotion-eligibility/spec.md)。

- 入口与影响面：新增营销中心；Coupon、CouponRedemption、/deals、/api/coupons/validate、/api/orders/estimate、src/lib/payments/coupon-holds.ts。
- 直接前置：[B7 #70 freeze-market-checkout-prices](../2026-12-31-freeze-market-checkout-prices/proposal.md)、[C3 #74 schedule-market-home-releases](../2026-12-31-schedule-market-home-releases/proposal.md)、[D1 #79 track-translation-coverage](../2026-12-31-track-translation-coverage/proposal.md)。
- 已合入的复用基线：[publish-configured-storefront-home](../../publish-configured-storefront-home/proposal.md)（[#8](https://github.com/durunsong/yoyo_mall/issues/8)）、[confirm-checkout-quote](../../confirm-checkout-quote/proposal.md)（[#11](https://github.com/durunsong/yoyo_mall/issues/11)）、[reserve-coupon-redemptions](../../reserve-coupon-redemptions/proposal.md)（[#18](https://github.com/durunsong/yoyo_mall/issues/18)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 活动与用券资格一致性。维护活动、优惠券、标题、说明和标签，绑定市场、币种、有效期、目标商品及已支持的优惠类型。前台活动、预览、用券和下单使用同一资格校验；展示不可用原因与明确时区。

**Non-Goals:** 沿用已有一单一券和核销释放规则，不擅定叠加、返券或另建优惠账；旧券保留原适用范围。

## Decisions

1. 把活动文案、市场、币种、商品、时段与已有券绑定；预览、活动页、验券和报价走一套资格判断。
2. 建单事务复核最后名额并复用 CouponRedemption 占用、核销和释放，失效时要求重新确认。
3. 页面可领不等于最终占有，因此试算只读，以事务成功为准并展示不可用原因。

## Risks / Trade-offs

- [页面可领不等于最终占有] → 以「两人争最后一个名额，取消获胜订单再重放通知」验证：预览不占券；最后名额只成功一次，取消按原流程释放，重复通知不二次核销。
- [回归与权限] → 隔离库验证精度、币种、并发重放和历史读路径。写入按业务键幂等并在本地事务内复核；外部结果不明先对账再重试。异常停用新规则，保留旧单查付退与对账，不以代码回滚撤销外部资金动作。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

配置市场甲限定的双语满额券，设置最后一个名额；从活动入口加购，在门槛上下、到期前后、跨市场切换及两个用户并发建单下验证。

### Acceptance Criteria

1. 活动展示与优惠资格一致；门槛、币种和过期边界可复算，乙市场不能套用。
2. 预览不占券；最后名额只成功一次，取消按原流程释放，重复通知不二次核销。
3. 失效需重新确认价格，不影响已下单金额；关闭活动后旧订单仍可查。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
