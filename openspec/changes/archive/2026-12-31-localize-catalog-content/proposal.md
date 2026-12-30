# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#58 翻译商品分类与规格](https://github.com/durunsong/yoyo_mall/issues/58) · `main` · A2（一期 · 动态内容双语化） · `YO-MARKETS-V1-A2`

## Why

Product、Category、ProductVariant、VariantAttribute 只存单份名称，英文页仍显示家具和 IKEA BILLY 书架。

## What Changes

- 按实体 ID＋语言保存商品及分类名称、描述、卖点、属性名值、规格、SEO 和图片替代文本。编辑页按语言保存及预览；统一公开查询和实时规格读取。旧值只作原文，提供可重跑的源语言确认与补录。
- 范围边界：保留商品 ID、slug、品牌型号、SKU、库存、评价原文和旧接口；不复制商品，不改金额。

## Capabilities

### New Capabilities

- `catalog-translations`：商品与规格的双语内容，见[行为与场景](specs/catalog-translations/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/products、/api/products、/api/categories、prisma/schema.prisma、src/lib/server/{products,categories,variants}.ts、/categories、/products/[id]。
- 直接前置：[A1 #57 publish-storefront-languages](../2026-12-31-publish-storefront-languages/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
