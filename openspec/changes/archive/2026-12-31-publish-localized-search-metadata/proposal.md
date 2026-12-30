# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#85 统一多语言索引与商品分享卡](https://github.com/durunsong/yoyo_mall/issues/85) · `main` · E4（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E4`

## Why

旧批次有商品索引与元信息；扩展语言路径、市场价格和动态译文后需要同步索引范围。

## What Changes

- 按已发布语种输出标题、描述、canonical、互指 hreflang、站点地图、分享图、结构化商品价格与可售状态；统一规范路径和可公开访问的市场上下文。内容变更触发更新。
- 范围边界：不索引草稿、预览、私有页、筛选组合或仅个人可见的定价，不承诺排名。无稳定公开价格不伪造 Offer。

## Capabilities

### New Capabilities

- `localized-search-indexing`：多语言索引与公开分享卡，见[行为与场景](specs/localized-search-indexing/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：src/app/{layout.tsx,sitemap.ts,robots.ts}、src/app/products/[id]/page.tsx、src/components/seo/seo-metadata.tsx、公开分类与页面。
- 直接前置：[E3 #84 enable-localized-catalog-links](../2026-12-31-enable-localized-catalog-links/proposal.md)、[B5 #68 align-market-catalog-prices](../2026-12-31-align-market-catalog-prices/proposal.md)、[D3 #81 review-translation-releases](../2026-12-31-review-translation-releases/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
