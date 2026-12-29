# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#17 让重复提交只生成一张有效订单](https://github.com/durunsong/yoyo_mall/issues/17) · `main` / C · `YO-SHOP-29a464d-15`

**入口、数据与操作**：登录用户在 /checkout 确认含两行的报价；双击、双标签并发 POST /api/orders、响应丢失后重发，再并发或超时重试 /api/payments/stripe/create-intent。

**代码边界**：src/app/(shop)/checkout/page.tsx、src/app/api/orders/route.ts、src/app/api/payments/stripe/create-intent/route.ts、prisma/schema.prisma。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让一次已确认的购买意图在并发、重发和渠道响应丢失时仍只对应一张订单、一组预留与一笔有效支付。

**Non-Goals:** 批量合并历史重复订单、删除旧流水或限制合法复购。

## Decisions

1. **建单防重**：以用户和 #11 同一次报价确认标识组成唯一键，由服务端复用同一尝试而非每次点击生成；在 #7 串行化事务一起写入订单、行预留和已接入的券占用，竞争后重读获胜结果。

2. **内容变更与复购**：保存规范化确认输入摘要，先核对身份与已有尝试，已提交的相同内容重读原结果；仅未提交尝试重新校验报价，避免过期掩盖已成功订单。

3. **支付登记恢复**：持久化初始化进度，复用 `order:${order.id}` 幂等键并按渠道和流水 ID 唯一登记；外部请求置于短事务之外，未知结果先查渠道再补记，无法确认则暂停重发。

## Risks / Trade-offs

旧流水可能重复 → 先只读盘点订单与渠道 ID，新增可空尝试关联和针对新记录的唯一保护，旧单仍可补付。隔离演练兼容读与停写回退，保留约束和待核对记录，不用重建订单恢复支付。

## Verification

隔离 PostgreSQL 并发执行 orders 和 create-intent，用支付替身注入提交前后断连、落库失败并验证旧单；与 #18 集成后在同一请求核对预留和券各一次。

验收依据（[#17](https://github.com/durunsong/yoyo_mall/issues/17)）：

- **AC1** 同一次尝试仅一张订单、每行一次预留、一个有效支付意图及对应本地记录；重复请求可查原结果。
- **AC2** 同键换地址、数量或券不复用旧金额；合法再次独立购买可创建新单。
- **AC3** 事务失败无半单；渠道已创建但本地记录失败可恢复且不多收，迁移与回退有历史兼容验证。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。

## 扩展与停写

新增可空 `orders.checkoutAttemptId` 和 `checkoutDigest`，按用户+尝试唯一。`payment_initializations` 按订单独占，渠道与流水 ID、已登记 paymentId 分别唯一；保留所有旧记录，不依赖历史数据已去重。上线前在授权环境只读比较以下统计，确认重复来源，不在生产直接试跑：

```sql
SELECT count(*) FROM orders;
SELECT count(*) FROM payments;
SELECT count(*) FROM (SELECT provider,"providerTransactionId" FROM payments
 WHERE "providerTransactionId" IS NOT NULL GROUP BY 1,2 HAVING count(*) > 1) duplicates;
```

先应用 `20261229000400_checkout_attempt` 再启用新写入。`PAUSE_CHECKOUT_ATTEMPTS=1` 暂停新报价、建单和新支付初始化，保留已提交订单重读、既有渠道查单和登记修复。不要删除保护或回退到绕过约束的写入端。一条无流水 ID 的初始化记录代表结果待查，按订单查 Stripe 并验证唯一匹配、用户、订单与原币金额；无匹配、多匹配或不可用时保留原记录，禁止重新创建。已知 ID 单独持久化，支付登记和关联同事务提交；旧单多流水需人工核对。#23 取消前须先核对初始化进度。
