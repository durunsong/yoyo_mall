# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#7 按订单行追踪现货预留与预售](https://github.com/durunsong/yoyo_mall/issues/7) · `main` / A · `YO-SHOP-29a464d-05`

## Why

建单只给跟踪且禁止缺货的商品预留；支付阶段按商品当前设置处理，预售无预留也可能进入扣减路径。

## What Changes

- 在现有串行化建单事务中记录每行实际预留的库存对象、数量和处置状态；提交或释放仅处理本单持有量，失败整笔回滚。不开新预售渠道，不把退款视为入库。旧单预留不明时先核对，不能挪用其他订单库存。
- 让每个订单行独立说明持有的库存对象、实际数量和处置结果，支付或取消时不依赖商品后来变动的设置。
- 不包含：新预售渠道、退款自动入库、推断历史预留归属。

## Capabilities

### New Capabilities

- `order-line-reservations`: 按订单行追踪现货预留与预售，详见[行为与场景](specs/order-line-reservations/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：prisma/schema.prisma 的 OrderItem、Inventory；src/app/api/orders/route.ts、src/lib/payments/apply-stripe-transition.ts。
- 直接前置：无，可独立开始。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
