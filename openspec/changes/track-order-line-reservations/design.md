# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#7 按订单行追踪现货预留与预售](https://github.com/durunsong/yoyo_mall/issues/7) · `main` / A · `YO-SHOP-29a464d-05`

**入口、数据与操作**：在隔离库准备一条普通 SKU、一条允许缺货 SKU 和一条不跟踪 SKU。登录从 /checkout 提交混合单，再切换商品跟踪设置，模拟付款或取消并重放。

**代码边界**：prisma/schema.prisma 的 OrderItem、Inventory；src/app/api/orders/route.ts、src/lib/payments/apply-stripe-transition.ts。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让每个订单行独立说明持有的库存对象、实际数量和处置结果，支付或取消时不依赖商品后来变动的设置。

**Non-Goals:** 新预售渠道、退款自动入库、推断历史预留归属。

## Decisions

1. **混合订单**：扩展 OrderItem 保存库存 ID、实际预留量和处置状态，建单 Serializable 事务内按规格或主商品单选库存并记录零预留，不在付款时反推。

2. **处置与重放**：在支付事务按未处置行做条件更新并检查库存下限，按记录的库存 ID 写入；处置标记与数量同提交，历史不明转核对。

3. **竞争与回滚**：在事务内条件检查可用量，任一行失败回滚全部写入；区分可重试并发冲突和确定缺货，不在部分提交后自行补扣。

## Risks / Trade-offs

未知历史行不能当成零持有 → 先增加可空字段，区分未知与明确为零；旧单先核对。异常暂停新增预留，保留账本、查单和通知，禁止恢复按当前商品配置扣库存。

## Verification

在隔离 PostgreSQL 对建单及 applyStripePaymentTransition 运行并发、重放和故障注入测试，逐行比对 quantity、reservedQuantity 和处置标记。

验收依据（[#7](https://github.com/durunsong/yoyo_mall/issues/7)）：

- **AC1** 仅普通 SKU 预留；付款一次扣实物及预留、取消一次仅释放，重放不重复。
- **AC2** 另一单持有的预留不变；零预留预售不报库存冲突。规格库存和主商品库存不得混扣。
- **AC3** 两客户抢最后一件仅一单成功；任何行失败不残留订单或预留，串行化冲突给可重试反馈。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

## 历史迁移前置（任务 1.3）

`main` 的前 10 条迁移缺少当前模型的 9 张表及 4 张表中的 31 列，直接重放会在 [#36](https://github.com/durunsong/yoyo_mall/pull/36) 改 `market_configs` 时报 P3018。`db push` 和从模型合成的基线不能检出此问题。本项是后续建单链路首个数据库前置，因此在订单行扩展之前增加[独立基线迁移](../../../prisma/migrations/20261228000150_storefront_baseline/migration.sql)，不改已应用的 SQL、不删旧对象。

- 已有 `MeasurementSystem` 时，仅检查枚举值和基线表列是否可访问，不重建、不回填。此检查不保证类型、约束和默认值一致。升级前仍须对照实际已部署版本执行只读 `prisma migrate status` 和 `prisma migrate diff`，核对部分唯一索引；差异未经确认不得执行。仅有模型而无迁移登记的数据库不可直接重放。
- 缺少该枚举时，事务内锁定 4 张受影响表（等锁上限 5 秒）。仅空表可补结构。订单、商品、运单、系统设置有旧行，或创建对象冲突时中止，不猜历史税费、保险、商品属性或运营政策。先核对历史与备份，再按失败记录处理；禁止盲目标记成功或重复执行。
- [#27](https://github.com/durunsong/yoyo_mall/issues/27) 负责从真实迁移重建隔离库并核对整链。不授权生产升级。线上另需确认备份可恢复、维护窗口及回退版本；保留旧表和新增字段，异常先停写、核账，不自动回填或恢复覆盖新交易。
