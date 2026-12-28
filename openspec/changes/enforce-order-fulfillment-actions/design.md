# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#24 用可追溯的发货与售后动作替代手改状态](https://github.com/durunsong/yoyo_mall/issues/24) · `main` / F · `YO-SHOP-29a464d-22`

**入口、数据与操作**：准备待付、已付、已发货、已退款订单。由 /admin/orders 和 /admin/orders/[id] 登记承运商与单号，再由顾客 /account/orders/[id] 查询物流及售后途径，验证通知失败重试。

**代码边界**：src/app/admin/orders、src/app/api/admin/orders、src/app/api/orders/[id]、src/app/account/orders/[id]、Shipment、现有通知模块。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让运营通过受约束的备货、发货和售后动作处理订单，顾客可核对运单、联系支持并获得真实的处理结果。

**Non-Goals:** 自动承运、独立工单系统、伪造历史物流或绕过资金操作。

## Decisions

1. **发货前置与运单**：列表和详情按状态给出备货与发货动作，服务端复核权限、支付和 #4 地址；一次事务写 Shipment、订单及操作人、原因、时间、结果，按操作标识防重。

2. **财务与取消分流**：让两条写路由共用状态约束，取消委托 #23、退款委托 #21；保留非状态字段合法更新，不能用前端下拉框代替服务端判断。

3. **通知和售后**：持久记录待通知结果，按运单和通知类型复用现有模块，提交后单独发送和重试；#19 详情按归属读取物流与已配置的人工联系途径。

## Risks / Trade-offs

旧客户端可能继续发送通用状态字段 → 先统一服务端约束再接按钮，保留合法读写，回退禁用新动作而不恢复手改终态；已发货记录与通知重试分离。

## Verification

对两条订单 PUT、发货动作、账户详情和通知替身运行隔离回归，核对未付、已付、已发、已退与老单；双语键盘验证确认和失败重试。

验收依据（[#24](https://github.com/durunsong/yoyo_mall/issues/24)）：

- **AC1** 未付款不可普通发货，缺必需运单字段不推进；重复提交不产生重复运单或通知，客户与后台状态一致。
- **AC2** 通用写接口不能直接标已退款；真实退款成功才更新财务状态，取消复用释放逻辑，不重复释放。
- **AC3** 通知失败不回滚已登记发货，允许单独重试；历史无单号给真实说明，售后入口可携订单号联系支持。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
