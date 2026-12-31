# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#140 B1 登记可翻译字段并盘点未上架草稿](https://github.com/durunsong/yoyo_mall/issues/140) · `YO-L10N-V1-B1` · `main`

## Why

`inventory()` 以已发布且在售商品为范围，用另一门中英语言推定来源；商品新建草稿无法进入原有翻译流程。

## What Changes

建立可由业务模块声明的字段清单：稳定资源与字段标识、源语与原文版本、目标语、语境、必译性、保护规则、风险等级、编辑入口及读写适配。分开授权草稿准备清单与公开覆盖率，支持按资源增量取数和分页扫描。以商品、分类和规格作首个适配。

**边界与兼容：** 只收录允许字段，不遍历任意 JSON；旧译文来源不明标待确认，不重写线上值。草稿、下架与停用数据不混入在售统计，固定词典单列。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `translation-coverage`: 让有权编辑者按稳定字段盘点未上架内容，并单独统计公开资源的已发布翻译，不以回退或草稿补足覆盖率。

## Impact

`src/lib/server/translation-inventory.ts`、`catalog-content.ts`、`src/lib/i18n/{coverage,draft-protection}.ts`、`/api/admin/translations`、`CatalogTranslation` 与 `TranslationWork`。

直接前置：[#137 A1](https://github.com/durunsong/yoyo_mall/issues/137) `register-storefront-locales`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#58](https://github.com/durunsong/yoyo_mall/issues/58)、[#76](https://github.com/durunsong/yoyo_mall/issues/76)、[#79](https://github.com/durunsong/yoyo_mall/issues/79)、[#80](https://github.com/durunsong/yoyo_mall/issues/80)。
