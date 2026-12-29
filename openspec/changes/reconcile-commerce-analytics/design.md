# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#25 按币种核对实收、退款与有效销量](https://github.com/durunsong/yoyo_mall/issues/25) · `main` / F · `YO-SHOP-29a464d-23`

**入口、数据与操作**：管理者进入 /admin/analytics 与 /admin/dashboard，准备 USD 已收 100、同期成功退 20、在途退 10、另一币种已收 50，另有未付款、取消、已付未发和跨期退款记录。

**代码边界**：src/app/api/admin/analytics/route.ts、src/app/admin/{analytics,dashboard}、Payment、OrderItem、退款记录。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让管理者区分成交、实际收款、成功退款与履约，按原币和事件日期核对净收、有效订单数及商品件数。

**Non-Goals:** 自动汇率转换、追溯改写历史账务或按退款金额猜测退货件数。

## Decisions

1. **原币净收**：按 #20 成功收款与 #21 成功退款流水分别聚合，保留全退前原始实收；按币种最小单位汇总，分开展示订单成交、支付、退款和履约。

2. **事件时间**：使用明确并显示的统计时区与左闭右开区间，以唯一流水和对应成功时间分组；不要把退款归回订单创建日或使用最后修改日。

3. **销量与追溯**：先确定有效支付与订单范围再汇总 OrderItem，避免多笔退款连接放大件数；两页消费同一 API 口径，提供按 #19 订单号回查依据，保留旧响应兼容。

## Risks / Trade-offs

旧订单缺原始事件时间或金额 → 未核实单独列出，禁止用更新时间代替收款日；新增分组口径并保留旧字段兼容，异常停用新聚合而不变更业务流水。

## Verification

在隔离数据上运行 analytics 路由与两页回归，按订单、收款、退款明细独立复算各币种与跨日边界，检查管理权限、空区间和接口失败。

验收依据（[#25](https://github.com/durunsong/yoyo_mall/issues/25)）：

- **AC1** 同期间 USD 实收 100、成功退款 20、净收 80；其他币种单列，未发货的真实收款不遗漏。
- **AC2** 取消、待付和重复通知不污染榜单；跨期退款按退款事件归期，筛选边界无重计。
- **AC3** 页面和 API 可逐笔回对测试记录，旧单资料不足不猜金额；空区间和异常可辨认。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
