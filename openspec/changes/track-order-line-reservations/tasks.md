# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#7 按订单行追踪现货预留与预售](https://github.com/durunsong/yoyo_mall/issues/7) · `main` / A · `YO-SHOP-29a464d-05`

前置：无，可独立开始。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/order-line-reservations/spec.md)

## 1. 混合订单

- [x] 1.1 补自动化回归：现货、允许缺货和不跟踪三行同时下单，再切换跟踪设置，断言仅现货有实际持有量，另外两行付款不报预留冲突。先运行并记录未满足的断言或已有保护。
- [x] 1.2 扩展 OrderItem 保存库存 ID、实际预留量和处置状态，建单 Serializable 事务内按规格或主商品单选库存并记录零预留，不在付款时反推。重跑本组用例，核实「混合订单」断言通过。
- [x] 1.3 先扩展可空预留字段并演练兼容读写：旧行未知转核对，新行明确零持有，停写后两类记录仍可区分。

## 2. 处置与重放

- [x] 2.1 补自动化回归：分别对两张持有同一 SKU 的订单付款和取消，再重放两种事件，断言付款仅扣本单实物与预留，取消仅减其预留，其他订单和主商品库存不变。先运行并记录未满足的断言或已有保护。
- [x] 2.2 在支付事务按未处置行做条件更新并检查库存下限，按记录的库存 ID 写入；处置标记与数量同提交，历史不明转核对。重跑本组用例，核实「处置与重放」断言通过。

## 3. 竞争与回滚

- [x] 3.1 补自动化回归：两人争最后一件，或第二行缺货、事务发生串行化冲突，断言最多一张有效订单；失败方无残留订单或预留，可重试冲突有提示。先运行并记录未满足的断言或已有保护。
- [x] 3.2 在事务内条件检查可用量，任一行失败回滚全部写入；区分可重试并发冲突和确定缺货，不在部分提交后自行补扣。重跑本组用例，核实「竞争与回滚」断言通过。

## 4. 集成验证

- [x] 4.1 在隔离 PostgreSQL 对建单及 applyStripePaymentTransition 运行并发、重放和故障注入测试，逐行比对 quantity、reservedQuantity 和处置标记。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 验证记录

- 本项集成 [PR #28](https://github.com/durunsong/yoyo_mall/pull/28) 的 `68bf197`，先合该项。Node 22.23.2 / pnpm 9.15.9 / PostgreSQL 18.1。隔离库执行 `20261228000200_order_line_reservations/migration.sql`，8 条旧行仍为空，Prisma migrate diff 无差异；未知预留不当作零，不执行历史批量回填。
- AC1：先跑 `YOYO_RESERVE_TEST=1 pnpm exec jest --runInBand --silent reservations.integration`，原 3 项失败；审查补测真实商品 PATCH 和先标取消再收到渠道取消，原 2 项失败。现 6 项全过。关闭跟踪不删持有中库存，修改跟踪需管理员；测试覆盖支付并发、串行化重试与取消重放。
- AC2：隔离库 `yoyo_reserve_test`、本地认证、Chrome + Playwright、127.0.0.1:35007，`node --require tsx/cjs tests/e2e/reservations.cjs` 通过。注册登录、真实加购、/cart → /checkout 建混合单，预留量为 1、0、0，改变跟踪后模拟支付成功及重放只扣一次。双单同规格付款后余 2 持 1、另一单取消后余 2 持 0；主商品余 9 不变。未使用真实渠道。
- AC3：末件竞争仅一张订单，第二行不足全回滚；注入 P2034 返回 409 可重试。处置缺库存时订单、支付与两行 HELD 原子回滚，历史行报 RESERVATION_REVIEW_REQUIRED。
- `pnpm build`、`pnpm type-check`、`pnpm exec eslint src --no-fix`（0 错误、298 警告）通过；`pnpm exec jest --runInBand --silent` 在预留库 78 例通过，另用 `yoyo_currency_test` / `YOYO_CURRENCY_TEST=1` 单跑 currency.integration 6 例通过。多笔支付的渠道状态核实属 [#20](https://github.com/durunsong/yoyo_mall/issues/20)，无渠道事件的人工取消与扫描属 [#23](https://github.com/durunsong/yoyo_mall/issues/23)，不能只看本地取消标记释放。不合并或部署本批。

### 2026-12-29 任务 1.3 补验（基线 `2de43d8`）

- [#52](https://github.com/durunsong/yoyo_mall/pull/52) 在 `16cfe0b` 改用 `pnpm db:migrate:deploy` 后，`python3 tests/e2e/batch.py --only reserve` 因缺少 `market_configs` 报 P3018。补入[历史基线](design.md#历史迁移前置任务-13)后，本分支在本机一次性 PostgreSQL 18.1 执行 12 条仓库迁移成功。另从原始 10 条迁移分别克隆 6 库，放入旧订单、旧商品、旧设置、同名市场表、错误枚举、仅有正确枚举，逐库用 `psql -X -v ON_ERROR_STOP=1` 执行基线均拒绝，核对列清单、枚举存在性及旧行未变。空库补齐后 `migrate diff --script` 仅列出历史品牌关联、字段、品牌表、通知模板表和旧枚举的移除建议，未执行删除。
- `pnpm build`、`pnpm exec jest --runInBand --silent`（购物车库 86 项，currency 和 reservations 分库各 6 项）、`node tests/e2e/cart-sync.cjs`、`node --require tsx/cjs tests/e2e/reservations.cjs` 通过。实际混合单持有 1/0/0，支付重放不二次扣减。`pnpm type-check`、`pnpm lint:check`（0 错误，286 警告）、`pnpm exec prisma validate` 通过。隔离容器已移除。无真实渠道或生产库操作。
