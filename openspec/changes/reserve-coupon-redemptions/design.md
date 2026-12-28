# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#18 锁定优惠券名额并在变更后重新计价](https://github.com/durunsong/yoyo_mall/issues/18) · `main` / C · `YO-SHOP-29a464d-16`

**入口、数据与操作**：准备限最后一次的券、满额券和免运券。两账户由 /cart 用券 → /checkout 减量或换线路 → 同时下单；分别模拟付款重放、明确取消及过期。

**代码边界**：src/lib/coupon.ts、src/app/api/coupons/validate、src/app/api/orders、src/lib/payments/apply-stripe-transition.ts、src/store/cart-store.ts、Cart 和 Checkout。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让购物车折扣随可用条件变化，并让最后一份优惠在建单、收款、取消和重复事件之间只归属一张订单。

**Non-Goals:** 变更现有券种或门槛、退款自动恢复券、擅自采用其他名额规则。

## Decisions

1. **优惠重算**：以券码和 #11 最新报价调用 validateCouponAndCalculateDiscount，变更立即标记旧优惠失效，在响应到达后按原币展示差额而非复用固定折扣。

2. **并发占用**：在 #7 建单事务内串行校验有效期、已核销量和未决占用，以订单与券唯一登记；竞争失败返回重新报价，不在事务外先通过再扣次。

3. **核销与释放**：把付款条件更新与占用转核销、usageCount 更新置于同一事务；为 #23 提供仅对持有状态生效的释放动作，退款不逆转已核销记录。

## Risks / Trade-offs

历史 usageCount 与新占用混算会多扣 → 新增订单级占用记录，只把未核销持有量计入额外占用，不回填未知旧单。异常停新占用，保留核销和核对；其他运营规则先确认。

## Verification

隔离库运行 coupon、报价、建单和支付处置测试，两用户争抢最后名额；与 #17 集成后同键并发并重放成功通知，核对库存、占用和 usageCount。

验收依据（[#18](https://github.com/durunsong/yoyo_mall/issues/18)）：

- **AC1** 减量跌破门槛、运费变化或券过期后重算并说明原因，不能按过期优惠继续。
- **AC2** 最后名额并发仅一单占用；建单事务失败不占用，重发成功事件只核销一次。
- **AC3** 取消与到期释放可重入，处理中不提前释放；历史有效券不因新逻辑重复扣次。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
