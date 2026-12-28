# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#3 统一结算币种和收退款金额单位](https://github.com/durunsong/yoyo_mall/issues/3) · `main` / A · `YO-SHOP-29a464d-01`

## Why

创建 Intent 固定乘 100，确认响应固定除 100，回调与退款已按币种换算。商品原价、市场币种、默认符号来源不同。

## What Changes

- 复用 toStripeMinorUnits 并统一反向展示、精度校验和币种来源；订单以确认币种冻结，币种不匹配阻止支付。保留既有 USD 契约及历史订单原值，不引入汇率服务。
- 让商品标价、订单原币、支付请求、退款和回调在同一精度规则下往返，不因展示设置而改变实收。
- 不包含：自动换汇、扩大可售市场或改写旧账。

## Capabilities

### New Capabilities

- `payment-currency`: 统一结算币种和收退款金额单位，详见[行为与场景](specs/payment-currency/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：src/lib/stripe.ts、src/lib/payments/{stripe-transition,refund}.ts、src/lib/currency.ts、src/app/api/orders/route.ts、商品卡和结算金额展示。
- 直接前置：无，可独立开始。
- 本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
