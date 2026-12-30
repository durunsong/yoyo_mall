# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#79 集中盘点缺译与过期译文](https://github.com/durunsong/yoyo_mall/issues/79) · `main` · D1（四期 · AI 翻译与审核） · `YO-MARKETS-V1-D1`

## Why

静态检查仅核对词典调用；动态内容没有统一分母、原文版本与失效提醒。

## What Changes

- 按资源、字段、语言和源版本盘点，明确可译必填字段分母、已发布覆盖率、缺译、草稿、待审核、过期和排除项；支持筛选、定位原编辑页和人工补译。新资源使用同一登记契约。
- 范围边界：静态词典与动态覆盖率分别统计；不将回退值算完成，不拿客户输入和历史账单做翻译源。

## Capabilities

### New Capabilities

- `translation-coverage`：动态翻译覆盖率与定位，见[行为与场景](specs/translation-coverage/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：新增 /admin 翻译中心；语言目录、商品/分类/搜索/装修/政策与通知编辑器、scripts/check-storefront-i18n.cjs。
- 直接前置：[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)、[A4 #60 configure-localized-search-prompts](../2026-12-31-configure-localized-search-prompts/proposal.md)、[A5 #61 localize-storefront-campaign-content](../2026-12-31-localize-storefront-campaign-content/proposal.md)、[A6 #62 localize-navigation-and-policies](../2026-12-31-localize-navigation-and-policies/proposal.md)、[A7 #63 localize-order-communications](../2026-12-31-localize-order-communications/proposal.md)、[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
