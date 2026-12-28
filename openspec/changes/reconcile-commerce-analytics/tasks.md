# Tasks

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#25 按币种核对实收、退款与有效销量](https://github.com/durunsong/yoyo_mall/issues/25) · `main` / F · `YO-SHOP-29a464d-23`

前置：[#19 complete-order-history](../complete-order-history/proposal.md)、[#20 reconcile-payment-transitions](../reconcile-payment-transitions/proposal.md)、[#21 reconcile-refund-operations](../reconcile-refund-operations/proposal.md)。本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

[验收清单](design.md#verification) · [场景](specs/commerce-analytics/spec.md)

## 1. 原币净收

- [x] 1.1 补自动化回归：区间内 USD 收 100、成功退 20、在途退 10，另一币种实收 50，含已付未发单，断言USD 实收 100、退款 20、净收 80，另一币种 50 单列，未发货收款不遗漏。先运行并记录未满足的断言或已有保护。
- [x] 1.2 按 #20 成功收款与 #21 成功退款流水分别聚合，保留全退前原始实收；按币种最小单位汇总，分开展示订单成交、支付、退款和履约。重跑本组用例，核实「原币净收」断言通过。

## 2. 事件时间

- [x] 2.1 补自动化回归：首期收款、次期成功退款并重放边界时刻通知，断言首期仅计实收，次期仅计退款，重复通知及在途记录不增加金额。先运行并记录未满足的断言或已有保护。
- [x] 2.2 使用明确并显示的统计时区与左闭右开区间，以唯一流水和对应成功时间分组；不要把退款归回订单创建日或使用最后修改日。重跑本组用例，核实「事件时间」断言通过。

## 3. 销量与追溯

- [x] 3.1 补自动化回归：混入待付、取消、重复通知、旧数据不足及空区间，断言无效订单不入榜，件数和去重订单数可核对，资料不足、空数据与加载失败分开显示。先运行并记录未满足的断言或已有保护。
- [x] 3.2 先确定有效支付与订单范围再汇总 OrderItem，避免多笔退款连接放大件数；两页消费同一 API 口径，提供按 #19 订单号回查依据，保留旧响应兼容。重跑本组用例，核实「销量与追溯」断言通过。

## 4. 集成验证

- [x] 4.1 在隔离数据上运行 analytics 路由与两页回归，按订单、收款、退款明细独立复算各币种与跨日边界，检查管理权限、空区间和接口失败。执行 `pnpm exec jest --runInBand` 和 `pnpm type-check`，记录命令、实际结果和未验原因。
- [x] 4.2 按 [Design](design.md#context) 的入口复跑 AC1–AC3，逐条附脱敏结果并交给 #27；阻断项不标通过。

## 验证与口径

main `bd920c7` + #24 `2a18541`。`analytics.integration` 先因缺 commerce 分组失败；加入原币流水后通过。旧 overview/charts 数值槽只统计配置币种的送达金额，返回 currency，不作为实收展示。按 `period` 滚动天数或显式 UTC `from`、`to` 复核 commerce，区间左闭右开，金额单位为原币最小单位。PAUSE_COMMERCE_REPORT=1 停新报表，不写资金记录。

- AC1：PostgreSQL 18.1 暂存样例 USD 100、成功退 20、在途退 10 净收 80，已付未发 EUR 50 单列；全退保留原始收款，未按金额猜测退货量。
- AC2：相邻毫秒边界下一期只计退款 80。待付、取消、缺日期不入榜，缺证据单列；同商品两行合计 3 件、1 单，退款不放大销量。订单数按首次实收归期，履约按该批收款单已登记的实际运单进度。
- AC3：401/403、无效区间 400、空样本、两页 Chrome 断网重试、原币明细和订单号链接通过。明细按区间加载，大区间数据量需部署前压测。`tests/e2e/fulfillment.cjs` 回归通过。
- `pnpm exec jest --runInBand --silent` 分库 169 通过；Prisma validate、`pnpm type-check`、`pnpm build`、双语 517 与缺键注入通过，`pnpm exec eslint src --no-fix` 0 错误、271 警告。跨项验收交 #27。
