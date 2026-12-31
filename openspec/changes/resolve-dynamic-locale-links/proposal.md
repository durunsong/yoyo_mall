# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#139 A3 让新语言链接和搜索索引自动生效](https://github.com/durunsong/yoyo_mall/issues/139) · `YO-L10N-V1-A3` · `main`

## Why

代理和切换路径使用 en-US|zh-CN 正则，`src/app/en-US` 与 `zh-CN` 有平行路由，新增语言不能只改目录。

## What Changes

按发布目录解析和生成语言化路径，复用内容页与稳定资源标识。路径优先、再取用户偏好和默认，切换保留搜索、筛选和页面上下文；按可公开的有效译文生成 canonical、hreflang、分享卡及站点地图。

**边界与兼容：** 保留原有中英、无前缀、ID、slug、旧 lang 参数和私有路径行为；不新增每语种路由副本，不索引预览、草稿或不可售资源。目录搜索匹配由 E1 负责。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `localized-catalog-routing`: 根据已发布语言解析公共链接，切语时保持资源和交易上下文，对无效地址沿用既有错误与回退规则。
- `localized-search-indexing`: 使规范链接、语言替代链接、分享卡和站点地图只引用当前可公开的资源版本。

## Impact

`src/proxy.ts`、`src/app/[locale]`、现有商品/分类/页面/活动路由、`src/lib/i18n/locale.ts`、语言切换、metadata、sitemap、`tests/e2e/catalog-links.cjs` 与 `localized-index.cjs`。

直接前置：[#137 A1](https://github.com/durunsong/yoyo_mall/issues/137) `register-storefront-locales`、[#138 A2](https://github.com/durunsong/yoyo_mall/issues/138) `publish-runtime-language-packs`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#6](https://github.com/durunsong/yoyo_mall/issues/6)、[#16](https://github.com/durunsong/yoyo_mall/issues/16)、[#67](https://github.com/durunsong/yoyo_mall/issues/67)、[#84](https://github.com/durunsong/yoyo_mall/issues/84)、[#85](https://github.com/durunsong/yoyo_mall/issues/85)。
