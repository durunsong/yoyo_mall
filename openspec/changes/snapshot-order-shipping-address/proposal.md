# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#4 保存收货信息并冻结订单地址](https://github.com/durunsong/yoyo_mall/issues/4) · `main` / A · `YO-SHOP-29a464d-02`

## Why

新地址默认为 US；提交时才匹配地址，忽略电话和第二行并改默认。订单依赖可编辑的地址簿，失败重试可能复用旧 ID。

## What Changes

- 先展示已保存地址与支持国家，校验目的地字段、电话、第二行和通知邮箱；设默认需显式选择。随订单在事务中保存最小必要快照，编辑使原选择失效。兼容旧单只读回退并标识来源，不猜测历史地址、不做改派。
- 让顾客确认的地址、电话和通知邮箱在下单后保持稳定，顾客查单和运营拣货读取同一份必要信息。
- 不包含：订单改派、推测历史快照、默认改写地址簿。

## Capabilities

### New Capabilities

- `order-shipping-address`: 保存收货信息并冻结订单地址，详见[行为与场景](specs/order-shipping-address/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/app/(shop)/checkout/page.tsx、src/app/api/user/addresses、src/app/api/orders、prisma/schema.prisma、前后台订单详情。
- 直接前置：无，可独立开始。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
