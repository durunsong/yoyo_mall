# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#20 确保支付重试和回调以落库结果为准](https://github.com/durunsong/yoyo_mall/issues/20) · `main` / D · `YO-SHOP-29a464d-18`

**入口、数据与操作**：隔离库创建持有库存与券的待付款单，从 /checkout 模拟首次失败需换卡、同一支付随后成功；并发调用确认和通知入口，重发、乱序并注入事务失败。

**代码边界**：src/lib/payments/{stripe-transition,apply-stripe-transition}.ts、src/app/api/payments/stripe/{confirm,webhook}、相关支付测试。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让顾客看到的付款结果与实际持久化记录一致，并让库存、优惠和订单在重复通知下只发生一次有效变化。

**Non-Goals:** 自动再次扣款、冲突订单自动发货、覆盖历史终态。

## Decisions

1. **支付可恢复**：修改 resolveStripePaymentTransition 的失败映射，保留可重试状态及原因；仅明确取消走释放路径，兼容已有响应字段，接口处理成功不等于已收款。

2. **统一原子推进**：两入口核对渠道 ID、订单归属、币种和最小单位，再复用同一事务更新 Payment、Order、#7 预留和 #18 占用；任一应写行失败整体回滚，不吞可重试错误。

3. **实际状态与异常**：检查每次条件更新计数，未命中重读持久化状态并区分已应用与冲突；不匹配或迟到收款独立记录并安排渠道复核，不覆盖已有终态。

4. **事件归期**：成功提交时保留原币实收和首次成功事件时间，不以最近修改时间替代；重复通知不得改变归期。

## Risks / Trade-offs

外部已收款但本地提交失败 → 保留渠道关联和待核对证据，允许通知重试与查单恢复；回退仅停新支付，不停接收与核对，不以改状态冲销资金。

## Verification

直接测试 applyStripePaymentTransition 以及 confirm、webhook 两个真实路由，隔离数据库核对响应与落库；与 #21 合并后重放支付及退款事件，保留签名验证和两类分发。

验收依据（[#20](https://github.com/durunsong/yoyo_mall/issues/20)）：

- **AC1** 可重试失败不永久取消；处理中不扣实物、不重复收款。成功后支付与订单匹配，库存、券各处置一次。
- **AC2** 状态条件未命中须读取实际值；成功后迟到失败不回退，已取消后迟到成功可追踪和补偿，金额不符不推进。
- **AC3** 测试直接调用写库函数和两条真实接口，断言响应、数据库、回调重试结果一致，不仅测辅助函数。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
