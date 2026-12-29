# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#11 在下单前确认含税费和配送的统一报价](https://github.com/durunsong/yoyo_mall/issues/11) · `main` / B · `YO-SHOP-29a464d-09`

## Why

购物车与结算预览缺关税及保险；建单才算完整金额，缺市场尝试回退其他国家，免邮阈值被当作关税参数。

## What Changes

- 复用定价函数提供服务端逐项报价；商品、地址、重量、线路或券变化时重算，报价带币种、有效期与版本。独立处理配送限制、税、关税、保险及优惠。未选地址明确为估算；不假定税率、险费、起征额或可运国家，不新增跨境代理。
- 让顾客确认的明细和最终订单使用同一份有效报价，运费、税、关税、保险和优惠均可独立核对。
- 不包含：猜测未配置费率、保险、起征额或国家，新增跨境代理。
- **BREAKING**：新建单必须能核对当前已确认报价。缺失或过期时返回可重新确认的明细，先接入结算界面再强制校验；已存在订单按原账单查付。

## Capabilities

### New Capabilities

- `checkout-quote`: 在下单前确认含税费和配送的统一报价，详见[行为与场景](specs/checkout-quote/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/lib/pricing.ts、src/app/{cart,(shop)/checkout}/page.tsx、src/app/api/{orders,coupons/validate}、MarketConfig、ShippingZone、商品详情配送摘要。
- 直接前置：[#3 unify-payment-currency](../unify-payment-currency/proposal.md)、[#4 snapshot-order-shipping-address](../snapshot-order-shipping-address/proposal.md)、[#5 stabilize-cart-synchronization](https://github.com/durunsong/yoyo_mall/blob/1de6146801f29986a23bd1183888e2be722ad750/openspec/changes/archive/2026-12-29-stabilize-cart-synchronization/proposal.md)。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)

## 存量库补充

上线代码不代表数据库已同步。向顾客列出目的地前复核可计价条件；若结算依赖的表或列尚未部署，保留购物车和地址簿，明确暂停并允许重试。提供独立只读检查，不在构建或用户请求中运行迁移，也不替运营选择费率。
