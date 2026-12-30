# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#69 切换市场时重算购物车与优惠](https://github.com/durunsong/yoyo_mall/issues/69) · `main` · B6（二期 · 多市场定价与交易） · `YO-MARKETS-V1-B6`

## Context

购物车有游客合并和同币检查；券含门槛、固定额、百分比等，未表达跨市场金额适用性。见[提案](proposal.md)及[行为契约](specs/cart-market-repricing/spec.md)。

- 入口与影响面：/cart、购物车抽屉、/api/cart、/api/cart/sync、/api/coupons/validate、src/lib/coupon.ts、src/lib/server/checkout-quote.ts。
- 直接前置：[B5 #68 align-market-catalog-prices](../2026-12-31-align-market-catalog-prices/proposal.md)。
- 已合入的复用基线：[stabilize-cart-synchronization](../2026-12-29-stabilize-cart-synchronization/proposal.md)（[#5](https://github.com/durunsong/yoyo_mall/issues/5)）、[confirm-checkout-quote](../../confirm-checkout-quote/proposal.md)（[#11](https://github.com/durunsong/yoyo_mall/issues/11)）、[merge-guest-cart-on-login](../../merge-guest-cart-on-login/proposal.md)（[#12](https://github.com/durunsong/yoyo_mall/issues/12)）、[reserve-coupon-redemptions](../../reserve-coupon-redemptions/proposal.md)（[#18](https://github.com/durunsong/yoyo_mall/issues/18)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 购物车试算与优惠重验。切换前服务端按目标市场逐行试算，列出差额、不可售行和失效优惠；确认再应用，保留 SKU 和数量。券显式限定市场与币种，金额门槛有币种依据才可用。旧券仅沿用可确认的旧口径。

**Non-Goals:** 无转换依据不套用固定额；预览不占券、不扣库存，不自动删行。保持同一购物车单一交易币和原登录合并契约。

## Decisions

1. 以已同步车版本、目标市场和交易币生成无副作用的逐行差异，复用券校验并标出不可结算原因。
2. 抽屉和整页共用取消与确认；比较版本再应用，保留行及数量，过时响应要求重新试算，衔接游客合并。
3. 客户端直接改总额会混币或覆盖并发改量，因此只接受最新服务端确认结果，不替顾客删行。

## Risks / Trade-offs

- [客户端直接改总额会混币或覆盖并发改量] → 以「用原币固定券在门槛上下试算及重新选券」验证：固定额不跨币裸用，门槛边界前后一致；失效提示可恢复，预览不消耗名额。
- [回归与权限] → 隔离库验证精度、币种、并发重放和历史读路径。写入按业务键幂等并在本地事务内复核；外部结果不明先对账再重试。异常停用新规则，保留旧单查付退与对账，不以代码回滚撤销外部资金动作。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

带两个 SKU、一个目标区禁售项和一张原币券，从抽屉换市场，分别取消、确认、重新选券并模拟登录合并及断网。

### Acceptance Criteria

1. 取消保留原购物车，确认后总计与逐行重算相符，禁售项需明确处理才能结算。
2. 固定额不跨币裸用，门槛边界前后一致；失效提示可恢复，预览不消耗名额。
3. 断网、跨标签改量、重复确认与游客合并不重复加购；无混币总和或旧响应回写。
4. 固定市场只换允许币种，带原币固定额券预览、取消再确认：取消不写入，确认按新币重算并提示失效券；禁售或缺价行保留且不能带入结算。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
