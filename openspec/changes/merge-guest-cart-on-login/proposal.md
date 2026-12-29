# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#12 支持游客加购与登录合并](https://github.com/durunsong/yoyo_mall/issues/12) · `main` / B · `YO-SHOP-29a464d-10`

## Why

首页与详情加购先弹登录，未认证时 CartSync 会清空本地车；已有登录购物车和同步接口。

## What Changes

- 允许游客从实际售卖入口保存最少的商品、规格和数量，展示金额不作结算依据。复用服务端同步能力，登录时校价验库存，合并成功再清游客草稿；退出后隔离账户。保持结算需登录，不做匿名支付和订单查询。
- 让未登录访客先选商品再登录，草稿与账户购物车只合并一次，并在身份切换时隔离不同顾客的内容。
- 不包含：游客支付、匿名查单、将本地展示金额当成成交价。

## Capabilities

### New Capabilities

- `guest-cart`: 支持游客加购与登录合并，详见[行为与场景](specs/guest-cart/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/components/{home,products,cart}、src/lib/cart/client.ts、src/store/cart-store.ts、src/app/api/cart/sync、登录弹窗。
- 直接前置：[#5 stabilize-cart-synchronization](https://github.com/durunsong/yoyo_mall/blob/1de6146801f29986a23bd1183888e2be722ad750/openspec/changes/archive/2026-12-29-stabilize-cart-synchronization/proposal.md)。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
