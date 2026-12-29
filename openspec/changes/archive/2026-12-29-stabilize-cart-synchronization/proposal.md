# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#5 保证购物车恢复与并发改量一致](https://github.com/durunsong/yoyo_mall/issues/5) · `main` / A · `YO-SHOP-29a464d-03`

## Why

登录恢复是异步的，失败也会标记完成；抽屉乐观修改期间可结算，服务端先读再写数量。

## What Changes

- 统一恢复中、就绪、同步中和可重试失败状态；同一用户及商品规格原子更新，以服务端行及数量校准。沿用现有 PUT/DELETE 与 Zustand，不在这里实现游客合并或支付清车。
- 让登录顾客在多页签修改、断网或刷新后都看到服务端确认的同一购物车，结算不读取未确认数量。
- 不包含：游客草稿合并、付款后的购物车处理。

## Capabilities

### New Capabilities

- `cart-synchronization`: 保证购物车恢复与并发改量一致，详见[行为与场景](specs/cart-synchronization/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/components/cart/{cart-sync,cart-drawer}.tsx、src/store/cart-store.ts、src/app/cart/page.tsx、src/app/api/cart、src/app/(shop)/checkout/page.tsx。
- 直接前置：无，可独立开始。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
