# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#85 统一多语言索引与商品分享卡](https://github.com/durunsong/yoyo_mall/issues/85) · `main` · E4（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E4`

## Context

旧批次有商品索引与元信息；扩展语言路径、市场价格和动态译文后需要同步索引范围。见[提案](proposal.md)及[行为契约](specs/localized-search-indexing/spec.md)。

- 入口与影响面：src/app/{layout.tsx,sitemap.ts,robots.ts}、src/app/products/[id]/page.tsx、src/components/seo/seo-metadata.tsx、公开分类与页面。
- 直接前置：[E3 #84 enable-localized-catalog-links](../2026-12-31-enable-localized-catalog-links/proposal.md)、[B5 #68 align-market-catalog-prices](../2026-12-31-align-market-catalog-prices/proposal.md)、[D3 #81 review-translation-releases](../2026-12-31-review-translation-releases/proposal.md)。
- 已合入的复用基线：[align-product-search-indexing](../../align-product-search-indexing/proposal.md)（[#16](https://github.com/durunsong/yoyo_mall/issues/16)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 多语言索引与公开分享卡。按已发布语种输出标题、描述、canonical、互指 hreflang、站点地图、分享图、结构化商品价格与可售状态；统一规范路径和可公开访问的市场上下文。内容变更触发更新。

**Non-Goals:** 不索引草稿、预览、私有页、筛选组合或仅个人可见的定价，不承诺排名。无稳定公开价格不伪造 Offer。

## Decisions

1. 用 E3 规范路径与 D3 发布结果构造可索引语言集合，统一 sitemap、canonical 和互指链接。
2. 页面与分享卡共用公开市场投影，按公开的 B5 价格生成结构化数据；撤回和下架触发失效。
3. 以私人偏好生成公开价格会串缓存，因此无稳定公开报价不输出 Offer，预览和故障页不索引。

## Risks / Trade-offs

- [以私人偏好生成公开价格会串缓存] → 以「解析商品结构化数据并切换公开市场和私人偏好」验证：结构化数据解析通过，价格、币种、可售性与公开页面一致，无跨市场缓存污染。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先用原入口和旧数据做对照，再小范围启用新读路径。回退时停用新入口并清理对应缓存，保留原有 URL、偏好和业务记录；不能绕过可见性、报价或授权校验。

## Verification

为双语商品、分类和内容页配置不同 SEO 与图片，无偏好访问 HTML 及 /sitemap.xml，随后撤回一语和下架商品。

### Acceptance Criteria

1. 标题、图片、语言与首屏一致，规范地址唯一、替代链接互指且返回有效页面。
2. 结构化数据解析通过，价格、币种、可售性与公开页面一致，无跨市场缓存污染。
3. 停用译文和下架页面移出索引，旧址指向有效规范页，私有、草稿与故障页面不索引。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
