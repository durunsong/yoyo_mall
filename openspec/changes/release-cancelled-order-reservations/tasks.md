# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#23 在取消或超时后安全释放预留](https://github.com/durunsong/yoyo_mall/issues/23) · `main` / E · `YO-SHOP-29a464d-21`

前置：[#7 track-order-line-reservations](../track-order-line-reservations/proposal.md)、[#18 reserve-coupon-redemptions](../reserve-coupon-redemptions/proposal.md)、[#20 reconcile-payment-transitions](../reconcile-payment-transitions/proposal.md)。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/order-reservation-release/spec.md)

## 1. 取消门槛

- [x] 1.1 补自动化回归：分别处理未创建支付、确认未付、仍可付款、处理中和已收款单，断言仅明确不能再收款的目标可释放，未到期扫描跳过，处理中或已收款不直接取消。先运行并记录未满足的断言或已有保护。
- [x] 1.2 后台及两条 PUT 路径汇合到统一服务；先锁定取消意图防止并发新建支付，核实是否有 #17 未决调用，查渠道并确认必要的取消已生效后才准入。重跑本组用例，核实「取消门槛」断言通过。

## 2. 幂等释放

- [x] 2.1 补自动化回归：人工取消与已到期扫描同时执行，重复运行并模拟写库失败，断言订单与 #7 库存、#18 券要么一起完成要么均未变，他单持有量不受影响。先运行并记录未满足的断言或已有保护。
- [x] 2.2 在短事务复核订单、支付和未处置状态，条件取消并释放实际持有量，任一冲突回滚重读；渠道已取消则恢复本地步骤而非再发外部请求。重跑本组用例，核实「幂等释放」断言通过。

## 3. 异常核对与停用

- [x] 3.1 补自动化回归：渠道查询失败、旧预留不明、付款通知先到或取消后迟到成功，断言不盲目释放，迟到收款有记录供核对，任务报告扫描数、跳过和失败，可停可重跑。先运行并记录未满足的断言或已有保护。
- [x] 3.2 按已确认配置和可注入时钟提供受控扫描入口，分批按订单复查，沿用 #20 异常记录；写明停用、重跑与按订单核对步骤，不自动部署定时器。重跑本组用例，核实「异常核对与停用」断言通过。
- [x] 3.3 用隔离时钟实际走一遍启用、停用与重跑说明，核对无期限配置时未启动扫描、历史未决记录可查询且未批量取消。

## 4. 集成验证

- [x] 4.1 隔离库注入时钟和可控渠道结果，运行两个更新路由、取消服务和批次重跑，核对库存、优惠、异常明细及扫描、跳过和失败计数。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 执行与恢复

仅经确认后为新建单设置正整数 `ORDER_TIMEOUT_SECONDS`，将到期时刻固定到订单。无配置、非法配置或清除配置时禁止扫描；旧单无 cancelAfter 不入批次。复核数据库与授权后单次执行 `pnpm exec tsx scripts/expire-orders.ts --run`，不传 `--run` 不操作。没有安装调度器。失败时按订单 ID 检查 cancellationStartedAt / cancellationBy / cancellationError、payment_initializations、payment_reviews 和渠道实际状态，勿手改终态。处理后重跑相同入口或后台“核对并取消订单”。未决初始化只能查单补登记，下一次才核对取消。渠道已取消则只补本地事务；已收款走收款核对，不释放。回退停扫描，不删除记录。

## 验证记录

main `bd920c7` + #22 `2dbaae6`。PostgreSQL 18.1 临时库迁移验证无漂移。`cancellation.integration` 先 5 失败（订单取消而券、库存仍 HELD），再 5 通过。

- AC1：两个 PUT、手动与扫描并发、同一目标重跑只释放自己的一份；Chrome 登录 `/admin/orders/[id]` 键盘取消，回查订单、行、实物预留。未到期不处理。
- AC2：未决初始化、处理中、待捕获、查单异常、旧行不明不释放。模拟查单时付款先提交，保留已扣库存；重跑 #20 取消后迟到成功，核对异常登记。Stripe 使用替身。
- AC3：渠道取消后券更新故障整笔回滚，再次查单恢复，渠道仅一次取消。隔离时钟 120 秒样例越界、错误计数、重跑通过。CLI 实际分别关闭和打开（空目标均扫描 0），120 仅为夹具值。
- `pnpm exec jest --runInBand --silent` 分库 158 通过；Prisma validate、`pnpm type-check`、`pnpm build`、双语 537 与缺键注入通过；`pnpm exec eslint src --no-fix` 0 错误、274 警告。Chrome shipping、recovery 通过；修正抽取的登录夹具未传 Prisma 后重跑 cancellation、refund 通过。
