# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#151 E1 让热搜配置和商品检索跟随语言](https://github.com/durunsong/yoyo_mall/issues/151) · `YO-L10N-V1-E1` · `main`

## Why

搜索配置使用 zh/en 和两组别名，presentPrompts 非中文一律取英文；translatedIds 仅检索中英。新增语种可能出现详情能看、搜索找不到。

## What Changes

按稳定条目 ID 和语言存提示、热词、推荐标签、别名及关键词意图；复用原页编辑和审核。按有效发布目录与市场检索译名/别名，保留跨语言召回和商品去重；区分翻译同一目标和市场独立推荐。兼容旧字段读写并提供可回退升级验证。

**边界与兼容：** 不让 AI 修改商品/分类目标、排序、开关、国家或链接，关键词不能因改显示标签指错结果。未译热词按现有隐藏规则，不展示未审稿；不对顾客搜索词实时翻译。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `localized-search-prompts`: 按语言发布搜索提示、热词和别名，使不同语言的检索和点击都指向正确的可售资源，不改变原有推荐意图。
- `multilingual-catalog-search`: 从有效发布范围检索多语译名和别名，按商品去重并保留销售限制。

## Impact

`/admin/settings` 搜索配置、`/api/admin/search-prompts`、`src/lib/products/prompts.ts`、`server/{search-prompts,prompt-identity,products}.ts`、搜索框/联想/统计。

直接前置：[#149 D3](https://github.com/durunsong/yoyo_mall/issues/149) `publish-multilingual-products`、[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#59](https://github.com/durunsong/yoyo_mall/issues/59)、[#60](https://github.com/durunsong/yoyo_mall/issues/60)、[#82](https://github.com/durunsong/yoyo_mall/issues/82)、[#83](https://github.com/durunsong/yoyo_mall/issues/83)、[#85](https://github.com/durunsong/yoyo_mall/issues/85)。
