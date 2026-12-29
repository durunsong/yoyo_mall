# Proposal

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#27 验收购物到退款全链路 E2E](https://github.com/durunsong/yoyo_mall/issues/27) · `main` / G · `YO-SHOP-29a464d-25`

## Why

现有单元测试覆盖部分工具函数，不能代替真实页面、持久化结果、支付通知和后台履约串联核验。

## What Changes

- 负责整批跨项 E2E；复用 Jest 和现有测试能力，隔离数据库、可控支付替身及获准的 Stripe 测试环境。按业务情景记录步骤与断言，留可重跑证据。不直接操作生产、真实扣款、发送真实邮件或以模拟代替渠道验收。
- 让购物、支付和售后整条链路在可重复的隔离环境中接受同一组业务断言，分开记录模拟、实际渠道和未验证结果。
- 不包含：生产操作、真实收付款、向真实收件人发送邮件、以单元测试或替身结果替代渠道实测。

## Capabilities

### New Capabilities

- `shopping-fulfillment-verification`: 验收购物到退款全链路 E2E，详见[行为与场景](specs/shopping-fulfillment-verification/spec.md)。

### Modified Capabilities

无既有主规格需要修改。

## Impact

- 涉及：docs/superpowers/specs/2026-08-29-independent-store-design.md、src/app、src/components、src/lib/payments、prisma/schema.prisma、Jest 及隔离浏览器回归。
- 直接前置：[#3 unify-payment-currency](../unify-payment-currency/proposal.md)、[#4 snapshot-order-shipping-address](../snapshot-order-shipping-address/proposal.md)、[#5 stabilize-cart-synchronization](https://github.com/durunsong/yoyo_mall/blob/1de6146801f29986a23bd1183888e2be722ad750/openspec/changes/archive/2026-12-29-stabilize-cart-synchronization/proposal.md)、[#6 unify-storefront-localization](../unify-storefront-localization/proposal.md)、[#7 track-order-line-reservations](../track-order-line-reservations/proposal.md)、[#8 publish-configured-storefront-home](../publish-configured-storefront-home/proposal.md)、[#9 publish-store-service-information](../publish-store-service-information/proposal.md)、[#10 stabilize-account-settings-rendering](../archive/2026-12-29-stabilize-account-settings-rendering/proposal.md)、[#11 confirm-checkout-quote](../confirm-checkout-quote/proposal.md)、[#12 merge-guest-cart-on-login](../merge-guest-cart-on-login/proposal.md)、[#13 enable-variant-purchasing](../enable-variant-purchasing/proposal.md)、[#14 improve-catalog-discovery](../improve-catalog-discovery/proposal.md)、[#15 unify-published-product-reviews](../unify-published-product-reviews/proposal.md)、[#16 align-product-search-indexing](../align-product-search-indexing/proposal.md)、[#17 deduplicate-checkout-attempts](../deduplicate-checkout-attempts/proposal.md)、[#18 reserve-coupon-redemptions](../reserve-coupon-redemptions/proposal.md)、[#19 complete-order-history](../complete-order-history/proposal.md)、[#20 reconcile-payment-transitions](../reconcile-payment-transitions/proposal.md)、[#21 reconcile-refund-operations](../reconcile-refund-operations/proposal.md)、[#22 recover-checkout-payment-results](../recover-checkout-payment-results/proposal.md)、[#23 release-cancelled-order-reservations](../release-cancelled-order-reservations/proposal.md)、[#24 enforce-order-fulfillment-actions](../enforce-order-fulfillment-actions/proposal.md)、[#25 reconcile-commerce-analytics](../reconcile-commerce-analytics/proposal.md)、[#26 track-shopping-funnel](../track-shopping-funnel/proposal.md)。
- 本项负责全部跨项 E2E，须在 #3–#26 均完成后给出结论。
- [批次索引](https://github.com/durunsong/yoyo_mall/issues/2) · [设计与验收](design.md) · [任务](tasks.md)
