# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#13 打通规格选购与移动端购买操作](https://github.com/durunsong/yoyo_mall/issues/13) · `main` / B · `YO-SHOP-29a464d-11`

## Why

详情查询和共享加购封装没有带齐规格；卡片操作默认透明，触屏发现困难。

## What Changes

- 查询有效规格，选择后同步图、价格、库存、可购状态，传递 variantId 到购物车和订单 SKU 快照。单规格保持快加，多规格先选；移动常显操作、滚出购买区再显示购买栏。展示已有材质、尺寸和适用信息，不猜商品属性，不改库存记账。
- 让顾客从触屏或键盘选择实际可售规格，并使所选图片、价格、库存和拣货 SKU 一直对应到订单行。
- 不包含：杜撰商品属性、改写库存记账或替代订单行预留。

## Capabilities

### New Capabilities

- `variant-purchasing`: 打通规格选购与移动端购买操作，详见[行为与场景](specs/variant-purchasing/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/lib/server/products.ts、src/components/products/{product-card,product-detail-client}.tsx、src/lib/cart/client.ts、/api/cart、/api/orders、ProductVariant。
- 直接前置：[#3 unify-payment-currency](../unify-payment-currency/proposal.md)、[#5 stabilize-cart-synchronization](https://github.com/durunsong/yoyo_mall/blob/1de6146801f29986a23bd1183888e2be722ad750/openspec/changes/archive/2026-12-29-stabilize-cart-synchronization/proposal.md)、[#7 track-order-line-reservations](../track-order-line-reservations/proposal.md)。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
