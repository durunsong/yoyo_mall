# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#19 在账户中查全订单并核对金额](https://github.com/durunsong/yoyo_mall/issues/19) · `main` / C · `YO-SHOP-29a464d-17`

## Why

列表只传状态，默认仅取 20 条，搜索仅当前结果；全部角标可能变成筛选数，金额写死美元。

## What Changes

- 沿用已有分页与状态分组，补服务端跨页搜索、稳定排序和可恢复分页。全部计数不随状态变，明确搜索范围；列表和详情按订单原币种。保留待付、物流与评价链接，不修改财务状态或历史金额。
- 让顾客在订单超过一页后仍能按状态、订单号和商品查到自己的历史订单，并从列表到详情核对原币金额。
- 不包含：变更订单财务状态、重算历史金额或更换已有操作入口。

## Capabilities

### New Capabilities

- `customer-order-history`: 在账户中查全订单并核对金额，详见[行为与场景](specs/customer-order-history/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/app/account/orders/{page.tsx,[id]/page.tsx}、src/app/api/orders/route.ts、src/app/api/orders/[id]/route.ts。
- 直接前置：[#3 unify-payment-currency](../unify-payment-currency/proposal.md)、[#6 unify-storefront-localization](../unify-storefront-localization/proposal.md)。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
