# Proposal

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#149 D3 保存并发布同一商品的多语言版本](https://github.com/durunsong/yoyo_mall/issues/149) · `YO-L10N-V1-D3` · `main`

## Why

商品编辑、目录译文发布和前台消费各自存在，缺少新建草稿到可选语言上线的一次明确操作。

## What Changes

接通名称、短描述、详情、卖点、SEO、分类、可译规格名及属性值。发布前列出语言/字段就绪情况，允许等待或只选就绪版本；保存并发布时对同一商品和所选版本做一致性检查，按已发布字段读取。可选缺项按目标语→可用默认语→原文，关键缺项不得被标成就绪。

**边界与兼容：** 不复制商品、SKU、库存或分类，不把颜色译名当规格主键；不翻译价格、库存、尺码编码和型号。未选语言保留安全旧版或明确回退；不绕过销售时段、市场禁售或角色审批。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `catalog-translations`: 让同一商品按选定就绪语言一致发布，保留规格身份、库存和交易条件，未发布改稿对顾客不可见。

## Impact

`/admin/products` 商品与分类编辑、`sku-editor.tsx`、商品读写 API、`catalog-content.ts`、`src/lib/server/products.ts`、分类列表/详情、商品详情与购物车。

直接前置：[#139 A3](https://github.com/durunsong/yoyo_mall/issues/139) `resolve-dynamic-locale-links`、[#147 D1](https://github.com/durunsong/yoyo_mall/issues/147) `edit-translations-inline`、[#148 D2](https://github.com/durunsong/yoyo_mall/issues/148) `gate-locale-releases`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

复用记录：[#58](https://github.com/durunsong/yoyo_mall/issues/58)、[#67](https://github.com/durunsong/yoyo_mall/issues/67)、[#68](https://github.com/durunsong/yoyo_mall/issues/68)、[#76](https://github.com/durunsong/yoyo_mall/issues/76)、[#81](https://github.com/durunsong/yoyo_mall/issues/81)。
