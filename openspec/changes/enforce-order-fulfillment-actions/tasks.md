# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#24 用可追溯的发货与售后动作替代手改状态](https://github.com/durunsong/yoyo_mall/issues/24) · `main` / F · `YO-SHOP-29a464d-22`

前置：[#4 snapshot-order-shipping-address](../snapshot-order-shipping-address/proposal.md)、[#19 complete-order-history](../complete-order-history/proposal.md)、[#21 reconcile-refund-operations](../reconcile-refund-operations/proposal.md)、[#23 release-cancelled-order-reservations](../release-cancelled-order-reservations/proposal.md)。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/order-fulfillment/spec.md)

## 1. 发货前置与运单

- [x] 1.1 补自动化回归：先尝试未付款发货及遗漏运单字段，再对已付单重复提交同一承运商与单号，断言前两次拒绝，合法操作只登记一张运单，顾客与后台状态一致。先运行并记录未满足的断言或已有保护。
- [x] 1.2 列表和详情按状态给出备货与发货动作，服务端复核权限、支付和 #4 地址；一次事务写 Shipment、订单及操作人、原因、时间、结果，按操作标识防重。重跑本组用例，核实「发货前置与运单」断言通过。

## 2. 财务与取消分流

- [x] 2.1 补自动化回归：分别经后台和通用订单写入口请求修改终态，再从专用动作取消与退款，断言直接改终态被拒绝，取消只释放一次，真实退款成功才推进对应财务状态。先运行并记录未满足的断言或已有保护。
- [x] 2.2 让两条写路由共用状态约束，取消委托 #23、退款委托 #21；保留非状态字段合法更新，不能用前端下拉框代替服务端判断。重跑本组用例，核实「财务与取消分流」断言通过。
- [x] 2.3 记录受限通用状态字段的替代动作，分别检查两个 PUT 接口拒绝绕过状态约束、合法非状态更新仍兼容。

## 3. 通知和售后

- [x] 3.1 补自动化回归：发货后通知失败，单独重试并从 /account/orders/[id] 查看物流及售后，断言不生成重复运单或重复成功通知，顾客可带订单号联系支持，无历史运单时不显示虚假信息。先运行并记录未满足的断言或已有保护。
- [x] 3.2 持久记录待通知结果，按运单和通知类型复用现有模块，提交后单独发送和重试；#19 详情按归属读取物流与已配置的人工联系途径。重跑本组用例，核实「通知和售后」断言通过。

## 4. 集成验证

- [x] 4.1 对两条订单 PUT、发货动作、账户详情和通知替身运行隔离回归，核对未付、已付、已发、已退与老单；双语键盘验证确认和失败重试。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 兼容与验收

main `bd920c7` + #23 `f2a5697` + #9 `499858b`，集成 `578a0f1`。两个 PUT 保留 notes 及 CANCELLED（#23 核对后取消），禁止直接提交其他状态。后台改用 PREPARE、SHIP、DELIVER，NOTIFY 只查原运单；退款仅走 #21。历史无凭据不可倒推发货。通知只在数据库提交后发送，SENDING 中断先按运单核对渠道，不能盲发。

- AC1：`fulfillment.integration` 先 3 失败（直接 SHIPPED 返回 200），再 3 通过。权限、实收、地址快照、字段与已退守卫；相同操作并发仅一单，改参数拒绝，记录操作人、依据及结果，确认送达后归属查询一致。
- AC2：两 PUT 拒绝绕过，备注可改。复跑 cancellation、refund，取消释放与退款分流。新增迁移仅 PostgreSQL 18.1 隔离验证，diff 无差异。
- AC3：Chrome `tests/e2e/fulfillment.cjs` 从列表进入详情键盘备货发货，未配置邮件时重试仅一张运单。Jest 邮件替身先失败再成功，后续重放不重复通知。双语账户核对单号、旧单缺号、无已核实联系方式、测试联系人带单号。无真实发信，#9 审核资料仍缺，不以夹具代替运营批准。
- `pnpm exec jest --runInBand --silent` 分库 168 通过；`pnpm type-check`、Prisma validate、`pnpm build`、双语 517 与缺键注入通过；`pnpm exec eslint src --no-fix` 0 错误、271 警告。Chrome cancellation、refund、history 同过。#27 负责跨链复验。
