# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#56 验收六期多市场经营全链路 E2E](https://github.com/durunsong/yoyo_mall/issues/56) · `main` · G1（六期收口 · 跨期 E2E） · `YO-MARKETS-V1-G1`

## Why

上一批 E2E 以同币购物与履约为基线，不能证明动态译文、市场独立价、装修发布、AI 审核和跨币报表已联通。

## What Changes

- 承担全批跨项 E2E 和最终验收证据。沿用隔离数据库、可控时间、桌面与手机浏览器、模拟翻译/汇率/物流和邮件箱；保留上一批回归。对真实支付测试渠道与外部供应商另列授权、执行结果及阻断。
- 范围边界：不迁移生产、不真实扣款或外发邮件；替身不能冒充获准渠道验证。各子项仍须本地独验，不把单项缺陷推迟到本项。

## Capabilities

### New Capabilities

- `market-operations-verification`：多市场经营全链路验收，见[行为与场景](specs/market-operations-verification/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：tests/e2e/{batch.py,storefront-localization.cjs,storefront-home.cjs,catalog.cjs,indexing.cjs,order-journey.cjs,shipping.cjs,refund.cjs,analytics.cjs}、.github/workflows/catalog-smoke.yml。
- 直接前置：[A1 #57 publish-storefront-languages](../2026-12-31-publish-storefront-languages/proposal.md)、[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)、[A3 #59 unify-bilingual-product-search](../2026-12-31-unify-bilingual-product-search/proposal.md)、[A4 #60 configure-localized-search-prompts](../2026-12-31-configure-localized-search-prompts/proposal.md)、[A5 #61 localize-storefront-campaign-content](../2026-12-31-localize-storefront-campaign-content/proposal.md)、[A6 #62 localize-navigation-and-policies](../2026-12-31-localize-navigation-and-policies/proposal.md)、[A7 #63 localize-order-communications](../2026-12-31-localize-order-communications/proposal.md)、[B1 #64 configure-sales-markets](../2026-12-31-configure-sales-markets/proposal.md)、[B2 #65 version-manual-exchange-rates](../2026-12-31-version-manual-exchange-rates/proposal.md)、[B3 #66 price-market-sellable-units](../2026-12-31-price-market-sellable-units/proposal.md)、[B4 #67 select-shopping-preferences](../2026-12-31-select-shopping-preferences/proposal.md)、[B5 #68 align-market-catalog-prices](../2026-12-31-align-market-catalog-prices/proposal.md)、[B6 #69 reprice-cart-on-market-change](../2026-12-31-reprice-cart-on-market-change/proposal.md)、[B7 #70 freeze-market-checkout-prices](../2026-12-31-freeze-market-checkout-prices/proposal.md)、[B8 #71 automate-exchange-rate-updates](../2026-12-31-automate-exchange-rate-updates/proposal.md)、[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)、[C2 #73 render-merchandising-modules](../2026-12-31-render-merchandising-modules/proposal.md)、[C3 #74 schedule-market-home-releases](../2026-12-31-schedule-market-home-releases/proposal.md)、[C4 #75 publish-localized-store-pages](../2026-12-31-publish-localized-store-pages/proposal.md)、[C5 #76 streamline-product-inventory-editing](../2026-12-31-streamline-product-inventory-editing/proposal.md)、[C6 #77 import-and-copy-catalog](../2026-12-31-import-and-copy-catalog/proposal.md)、[C7 #78 audit-admin-operations](../2026-12-31-audit-admin-operations/proposal.md)、[D1 #79 track-translation-coverage](../2026-12-31-track-translation-coverage/proposal.md)、[D2 #80 draft-protected-ai-translations](../2026-12-31-draft-protected-ai-translations/proposal.md)、[D3 #81 review-translation-releases](../2026-12-31-review-translation-releases/proposal.md)、[E1 #82 extend-market-search-discovery](../2026-12-31-extend-market-search-discovery/proposal.md)、[E2 #83 measure-search-outcomes](../2026-12-31-measure-search-outcomes/proposal.md)、[E3 #84 enable-localized-catalog-links](../2026-12-31-enable-localized-catalog-links/proposal.md)、[E4 #85 publish-localized-search-metadata](../2026-12-31-publish-localized-search-metadata/proposal.md)、[E5 #86 target-market-promotions](../2026-12-31-target-market-promotions/proposal.md)、[E6 #87 segment-consenting-customers](../2026-12-31-segment-consenting-customers/proposal.md)、[E7 #88 deliver-reviewed-market-email](../2026-12-31-deliver-reviewed-market-email/proposal.md)、[F1 #89 configure-shipping-lanes](../2026-12-31-configure-shipping-lanes/proposal.md)、[F2 #90 validate-landed-cost-policies](../2026-12-31-validate-landed-cost-policies/proposal.md)、[F3 #91 track-cross-border-shipments](../2026-12-31-track-cross-border-shipments/proposal.md)、[F4 #92 manage-cross-border-returns](../2026-12-31-manage-cross-border-returns/proposal.md)、[F5 #93 reconcile-market-reporting-currencies](../2026-12-31-reconcile-market-reporting-currencies/proposal.md)、[F6 #94 analyze-market-conversion](../2026-12-31-analyze-market-conversion/proposal.md)。
- 本项负责全部 38 个功能项集成后的跨期 E2E，含旧批次回归。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
