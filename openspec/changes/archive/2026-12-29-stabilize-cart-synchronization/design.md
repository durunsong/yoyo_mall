# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#5 保证购物车恢复与并发改量一致](https://github.com/durunsong/yoyo_mall/issues/5) · `main` / A · `YO-SHOP-29a464d-03`

**入口、数据与操作**：有存量商品 A 的登录账户，在两标签页由商品卡和抽屉同时加购、改量、删除并立即进 /checkout；模拟慢响应、断网和不足库存。

**代码边界**：src/components/cart/{cart-sync,cart-drawer}.tsx、src/store/cart-store.ts、src/app/cart/page.tsx、src/app/api/cart、src/app/(shop)/checkout/page.tsx。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让登录顾客在多页签修改、断网或刷新后都看到服务端确认的同一购物车，结算不读取未确认数量。

**Non-Goals:** 游客草稿合并、付款后的购物车处理。

## Decisions

1. **恢复就绪**：用 Zustand 共享恢复中、就绪、同步中和可重试失败状态；按会话隔离结果，避免失败也设置就绪。

2. **同规格并发**：针对 PostgreSQL 空 variantId 补无规格行的条件唯一约束，保留已有复合唯一键；事务内校验可售量并原子递增，冲突重读而非覆盖。

3. **改量与删除确认**：沿用 PUT/DELETE，按行排序请求并拦截过时响应，冲突或结果不明先重新拉取，避免盲重放增量；抽屉、整车和结算共用就绪判断。

## Risks / Trade-offs

空规格唯一约束可能保留重复行 → 先只读盘点冲突，异常行待核对再启用约束，不自动删行；回退保持唯一保护并暂停冲突写入。

## Verification

扩展 cart-store、cart/client、CartSync 和购物车路由测试，隔离 PostgreSQL 并发发请求，两个标签页核对角标、抽屉与整车。

验收依据（[#5](https://github.com/durunsong/yoyo_mall/issues/5)）：

- **AC1** 初始恢复完成前不跳空车；失败可重试，真实空车才给返回选购入口。
- **AC2** 同规格两次有效加购数量累加，无规格不重复成行，不同规格不合并；库存不足不超卖。
- **AC3** 未同步成功不能按旧数量结算；失败回滚并可重试，角标、抽屉、整车与刷新结果一致。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
