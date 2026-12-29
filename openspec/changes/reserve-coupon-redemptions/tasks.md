# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#18 锁定优惠券名额并在变更后重新计价](https://github.com/durunsong/yoyo_mall/issues/18) · `main` / C · `YO-SHOP-29a464d-16`

前置：[#7 track-order-line-reservations](../track-order-line-reservations/proposal.md)、[#11 confirm-checkout-quote](../confirm-checkout-quote/proposal.md)。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/coupon-redemptions/spec.md)

## 1. 优惠重算

- [x] 1.1 补自动化回归：使用满额券后减量、免运券换线路或确认前券过期，断言优惠与应付重新计算，说明失效原因，不能按旧金额提交。先运行并记录未满足的断言或已有保护。
- [x] 1.2 以券码和 #11 最新报价调用 validateCouponAndCalculateDiscount，变更立即标记旧优惠失效，在响应到达后按原币展示差额而非复用固定折扣。重跑本组用例，核实「优惠重算」断言通过。

## 2. 并发占用

- [x] 2.1 补自动化回归：两个用户同时使用最后一次优惠并模拟其中一单写入失败，断言仅一单可持有，事务失败不留名额、库存或订单。先运行并记录未满足的断言或已有保护。
- [x] 2.2 在 #7 建单事务内串行校验有效期、已核销量和未决占用，以订单与券唯一登记；竞争失败返回重新报价，不在事务外先通过再扣次。重跑本组用例，核实「并发占用」断言通过。
- [x] 2.3 隔离演练新增占用记录与停写回退：既有 usageCount 不重算，未核实旧单不追加核销，历史未决操作仍可查。

## 3. 核销与释放

- [x] 3.1 补自动化回归：重放支付成功，另单重复取消或明确到期，再读取历史核销，断言成功仅增一次，明确未付才释放，处理中不释放，历史不重扣。先运行并记录未满足的断言或已有保护。
- [x] 3.2 把付款条件更新与占用转核销、usageCount 更新置于同一事务；为 #23 提供仅对持有状态生效的释放动作，退款不逆转已核销记录。重跑本组用例，核实「核销与释放」断言通过。

## 4. 集成验证

- [x] 4.1 隔离库运行 coupon、报价、建单和支付处置测试，两用户争抢最后名额；与 #17 集成后同键并发并重放成功通知，核对库存、占用和 usageCount。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 验证记录

集成 #17 `ed31273` 及其后验证记录，目标 main `bd920c7`。先复现历史券重复计数 1→2、停写仍建单、无持有记录、购物车减量无门槛提示。回归发现数量同步重挂组件后丢失目的地，已将选择保留在购物车页。

- AC1：`tests/e2e/shipping.cjs` 在 Chrome 实测 114→107 USD，减量后原优惠立即撤下并说明门槛，增量恢复 107，移除回到 114。独立 quote 测试覆盖运费从 0 变 4、免运额同步变化，以及过期后阻断建单。
- AC2：隔离 PostgreSQL 18.1，建单串行化事务内读取已核销与 HELD 合计并写入独占记录，两个账户竞争最后名额、同键并发仅 1 单持有；故障约束拒绝订单行写入，预留和占用都回滚。支付处理中仍持有，重放成功只核销一次，退款不还券。
- AC3：重复确认取消仅释放一次，另一单可重新使用。无存量持有凭据不改历史用量。`20261229000500_coupon_holds` 迁移前后均为 3 券、历史用量合计 4，`prisma migrate diff --exit-code` 无差异。`PAUSE_COUPON_HOLDS=1` 停新占用，原记录与核销保留。超时扫描由 #23 核实未付后调用释放，未配置生产调度。
- `pnpm exec prisma validate`、`pnpm type-check`、`pnpm build` 通过；`pnpm exec eslint src --no-fix` 0 错误、276 警告，双语 532 处与缺键注入通过。`pnpm exec jest --runInBand --silent` 含分库 101+6+6+9+8+1+3+4=138 通过；另跑 cart-sync、reservations 通过。渠道使用测试替身，整体验收交 #27。
