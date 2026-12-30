# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#92 跟踪退换申请与原币退款](https://github.com/durunsong/yoyo_mall/issues/92) · `main` · F4（六期 · 物流、税费、售后与分析） · `YO-MARKETS-V1-F4`

## Context

已支持人工售后入口及原币退款，但跨市场顾客还需要能跟踪申请、审核和处理结果。见[提案](proposal.md)及[行为契约](specs/order-line-aftercare/spec.md)。

- 入口与影响面：/returns、/contact、/account/orders/[id]、/admin/orders/[id]、/api/admin/orders/[id]/refund、RefundOperation、OrderAction。
- 直接前置：[F3 #91 track-cross-border-shipments](../2026-12-31-track-cross-border-shipments/proposal.md)、[F2 #90 validate-landed-cost-policies](../2026-12-31-validate-landed-cost-policies/proposal.md)、[C7 #78 audit-admin-operations](../2026-12-31-audit-admin-operations/proposal.md)。
- 已合入的复用基线：[publish-store-service-information](../../publish-store-service-information/proposal.md)（[#9](https://github.com/durunsong/yoyo_mall/issues/9)）、[complete-order-history](../../complete-order-history/proposal.md)（[#19](https://github.com/durunsong/yoyo_mall/issues/19)）、[reconcile-refund-operations](../../reconcile-refund-operations/proposal.md)（[#21](https://github.com/durunsong/yoyo_mall/issues/21)）、[enforce-order-fulfillment-actions](../../enforce-order-fulfillment-actions/proposal.md)（[#24](https://github.com/durunsong/yoyo_mall/issues/24)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 订单行退换与原币退款。按有效已审政策展示适用条件，订单行关联申请、原因、数量、审核结论、退件信息和进度。退货、换货与退款分开记录；退款复用原操作编号、在途余额和对账。政策不明转人工，不代定时限与费用。

**Non-Goals:** 保留旧联系渠道及旧退款，申请不等于退款成功；不自动回库存、退券、换汇或生成未经批准的替换订单。

## Decisions

1. 在订单行上记录申请数量、已审政策版本、审核、退件及进度，按归属和剩余可申请量并发校验。
2. 分离退换、库存处置和退款；沿用 RefundOperation 复核原币成功及在途余额，按操作号核对通知与重试。
3. 申请直接触发退款会造成重复支付，因此未核准政策转人工，外部未知先核查，不自动入库、退券或补单。

## Risks / Trade-offs

- [申请直接触发退款会造成重复支付] → 以「部分退后改汇率，重放通知、模拟在途争议再退余额」验证：原币在途加成功不超实收；失败可核对重试，重放不重复入账，汇率变化不影响退款。
- [回归与权限] → 隔离库验证精度、币种、并发重放和历史读路径。写入按业务键幂等并在本地事务内复核；外部结果不明先对账再重试。异常停用新规则，保留旧单查付退与对账，不以代码回滚撤销外部资金动作。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

对已送达两件的订单申请退一件，后台审核、登记退件并部分退款，重试后再退余额；另测换货、拒绝和在途争议。

### Acceptance Criteria

1. 订单行数量与进度一致，客户只能看本人；超量、重复或未知政策不触发自动退款。
2. 原币在途加成功不超实收；失败可核对重试，重放不重复入账，汇率变化不影响退款。
3. 换货或拒绝不记退款，库存处置独立留痕；审核与通知可追溯，历史订单可读。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
