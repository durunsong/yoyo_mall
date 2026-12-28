# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#20 确保支付重试和回调以落库结果为准](https://github.com/durunsong/yoyo_mall/issues/20) · `main` / D · `YO-SHOP-29a464d-18`

前置：[#17 deduplicate-checkout-attempts](../deduplicate-checkout-attempts/proposal.md)、[#18 reserve-coupon-redemptions](../reserve-coupon-redemptions/proposal.md)。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/payment-transitions/spec.md)

## 1. 支付可恢复

- [x] 1.1 补自动化回归：首次付款失败需换卡，随后同一支付进入处理中并成功，断言拒付不永久取消，处理中不扣实物或要求再次付款，最终真实收款后才确认。先运行并记录未满足的断言或已有保护。
- [x] 1.2 修改 resolveStripePaymentTransition 的失败映射，保留可重试状态及原因；仅明确取消走释放路径，兼容已有响应字段，接口处理成功不等于已收款。重跑本组用例，核实「支付可恢复」断言通过。

## 2. 统一原子推进

- [x] 2.1 补自动化回归：同一成功事件并发到达确认和通知入口，写库中途报错后重放，断言事务失败不部分推进，重试成功后订单、支付一致，库存及优惠各处置一次。先运行并记录未满足的断言或已有保护。
- [x] 2.2 两入口核对渠道 ID、订单归属、币种和最小单位，再复用同一事务更新 Payment、Order、#7 预留和 #18 占用；任一应写行失败整体回滚，不吞可重试错误。重跑本组用例，核实「统一原子推进」断言通过。
- [x] 2.3 为后续 #25 保留原币实收与首次成功的事件时间，验证重复成功不改时间、后续状态变动不抹除收款依据，未知旧时间不补造。

## 3. 实际状态与异常

- [x] 3.1 补自动化回归：成功后迟到失败、金额不符或已释放订单又收到成功，断言返回实际状态，异常有可追溯核对记录，既不直接发货也不重复扣款。先运行并记录未满足的断言或已有保护。
- [x] 3.2 检查每次条件更新计数，未命中重读持久化状态并区分已应用与冲突；不匹配或迟到收款独立记录并安排渠道复核，不覆盖已有终态。重跑本组用例，核实「实际状态与异常」断言通过。

## 4. 集成验证

- [x] 4.1 直接测试 applyStripePaymentTransition 以及 confirm、webhook 两个真实路由，隔离数据库核对响应与落库；与 #21 合并后重放支付及退款事件，保留签名验证和两类分发。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 本地验收

main `bd920c7` + #19 `d8ceb5b`，Node 22 / PostgreSQL 18.1 / Next 16.3.3。`stripe-transition.test`、`transition.integration` 先 3 失败、8 通过，再 11 通过。渠道查询、签名校验返回值为测试替身，不代表真实 Stripe 联通。

- AC1：真实 confirm 和 webhook 路由在换卡后保持 PENDING 与两项占用，记录拒付码；处理中不扣货；成功才扣货核销。界面移除 SDK 返回即成功提示。完整换卡界面留 #22/#27。
- AC2：实收与原币一致时首次提交写 receivedMinor、paidAt（事件时间，主动确认先到则首次确认时间，保留来源）。重放不改时间，迟到失败返回已确认；错误 ID、归属、金额、取消后收款不推进，事务外登记 payment_reviews，按渠道 ID 查单复核，禁止据此直接发货。历史数据不推断。
- AC3：券更新故障导致整笔回滚，确认与回调并发重放均成功，仅一次核销。签名失败 400，无写入。新增迁移仅隔离库演练，Prisma diff 无差异。`pnpm exec jest --runInBand --silent` 分库共 145 通过，`pnpm type-check`、Prisma validate、`pnpm build`、双语 532 及缺键注入通过；`pnpm exec eslint src --no-fix` 0 错误、275 警告。Chrome 通过 shipping、reservations、cart-sync、history、variant-selection。#21 共同回归及前台完整换卡链路未据此勾选。

#21 联调：支付与退款共用 webhook，回归命令与结果见 [退款验证](../reconcile-refund-operations/tasks.md)。

#22 联调：Chrome 从账户补付进入结算，SDK 替身先换卡失败，原页面再提交后仅查单，延迟入账后显示订单号；结合上方真实路由并发、事务失败和重放证据核对 AC1–AC3。渠道实测不在此替代。
