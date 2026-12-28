# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#3 统一结算币种和收退款金额单位](https://github.com/durunsong/yoyo_mall/issues/3) · `main` / A · `YO-SHOP-29a464d-01`

**入口、数据与操作**：准备 USD 12.99、JPY 500 两组隔离样例。由 /products/[id] 加购至 /checkout，调用 /api/payments/stripe/create-intent、confirm 与退款，核对支付参数、回调和订单显示。

**代码边界**：src/lib/stripe.ts、src/lib/payments/{stripe-transition,refund}.ts、src/lib/currency.ts、src/app/api/orders/route.ts、商品卡和结算金额展示。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让商品标价、订单原币、支付请求、退款和回调在同一精度规则下往返，不因展示设置而改变实收。

**Non-Goals:** 自动换汇、扩大可售市场或改写旧账。

## Decisions

1. **原币往返**：复用 `toStripeMinorUnits` 的币种规则并提供对称反算，替换创建与确认中的固定乘除 100，避免日元金额放大。

2. **拒绝不合法的计价**：在舍入前用十进制值校验允许币种、精度与范围，核对商品与市场，建单原子保存确认币种，不信任浏览器符号。

3. **历史账单与退款**：让商品卡、结算和历史显示显式传币种；确认与回调对照订单和 Payment，退款沿用原币可退额校验，独立退款并发留给 #21。

## Risks / Trade-offs

误用新默认币种会污染旧单 → 先验证原币读路径，再切换创建入口；异常停发新请求，保留原币查单、通知与对账，不以回退代码冲销支付。

## Verification

扩展 stripe-transition、refund 及 Stripe 适配器测试，用隔离订单核对创建、确认、通知、部分退款及全退的原币值和最小单位。

验收依据（[#3](https://github.com/durunsong/yoyo_mall/issues/3)）：

- **AC1** USD、JPY 样例分别传 1299、500；反向展示与原金额一致，部分退款和全退累计不超过实收。
- **AC2** 零小数币种的非法小数、未支持币种、商品与市场币种冲突在发起支付前失败，不静默取整或换符号。
- **AC3** 自动测试覆盖创建、确认、退款适配器和回调匹配；变更默认币种不改变历史账单。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
