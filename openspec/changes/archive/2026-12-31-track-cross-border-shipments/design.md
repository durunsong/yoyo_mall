# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#91 让跨境包裹进度可追踪](https://github.com/durunsong/yoyo_mall/issues/91) · `main` · F3（六期 · 物流、税费、售后与分析） · `YO-MARKETS-V1-F3`

## Context

旧流程能登记发货、承运商和跟踪号，需按市场对接线路信息、进度和多语言异常通知。见[提案](proposal.md)及[行为契约](specs/shipment-progress/spec.md)。

- 入口与影响面：/admin/orders/[id]、/api/admin/orders/[id]、Shipment、OrderAction、src/lib/server/fulfillment.ts、/account/orders/[id]。
- 直接前置：[F1 #89 configure-shipping-lanes](../2026-12-31-configure-shipping-lanes/proposal.md)、[A7 #63 localize-order-communications](../2026-12-31-localize-order-communications/proposal.md)。
- 已合入的复用基线：[snapshot-order-shipping-address](../../snapshot-order-shipping-address/proposal.md)（[#4](https://github.com/durunsong/yoyo_mall/issues/4)）、[complete-order-history](../../complete-order-history/proposal.md)（[#19](https://github.com/durunsong/yoyo_mall/issues/19)）、[enforce-order-fulfillment-actions](../../enforce-order-fulfillment-actions/proposal.md)（[#24](https://github.com/durunsong/yoyo_mall/issues/24)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 物流事件与异常通知。沿用真实发货动作，按线路维护允许的承运商、追踪链接、时效和本地化展示。记录可核验的进度来源、事件时间与异常，处理重复和乱序；无外部源允许授权人工更新并标明来源。

**Non-Goals:** 不自动购买面单或虚构轨迹，不更改付款状态；未知物流不自动判送达，旧无轨迹订单保留原单号。

## Decisions

1. 在已付款可履约动作上校验线路及承运商，用许可模板生成追踪地址，关联 Shipment 与 OrderAction。
2. 记录来源、事件标识及发生时间，去重后按合法状态流转更新，按 A7 发通知；无外部源时标记授权手工更新。
3. 以接收时间覆盖会让已送达回退，因此保留晚到事实但不倒退终态，故障只提示待核查。

## Risks / Trade-offs

- [以接收时间覆盖会让已送达回退] → 以「重放运输、延误、送达及迟到事件，再模拟服务失败」验证：重复事件只通知一次，迟到事件不回退终态，服务失败可重试且不伪造状态。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

为已付款可履约测试单选线路、登记运单，模拟运输中、重复更新、延误、送达及迟到事件；从客户订单和通知查看。

### Acceptance Criteria

1. 前后台单号、时间和状态一致，追踪目标安全且符合对应承运商。
2. 重复事件只通知一次，迟到事件不回退终态，服务失败可重试且不伪造状态。
3. 未付款、已取消、非本人查询或无权更新被拒；历史手动记录仍可见。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
