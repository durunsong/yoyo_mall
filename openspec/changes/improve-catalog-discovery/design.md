# Design

## Context

[#2 打通独立站购物与履约](https://github.com/durunsong/yoyo_mall/issues/2) · [#14 按真实分类和条件找到商品](https://github.com/durunsong/yoyo_mall/issues/14) · `main` / B · `YO-SHOP-29a464d-12`

**入口、数据与操作**：准备父子分类、有货/售罄商品、准确型号与相似名称。从页头搜索或 /categories 进入 /products，筛选、翻页、进详情并返回；再打开失效分类和无结果词。

**代码边界**：src/components/layout/shadcn-header.tsx、src/components/products/{product-search,product-list-client}.tsx、src/app/products/page.tsx、src/lib/server/products.ts、src/lib/products/query.ts。现状见 [Proposal](proposal.md#why)。

## Goals / Non-Goals

**Goals:** 让顾客从真实分类、用途或准确型号找到已发布商品，并能分享筛选结果、返回原位置或从空结果恢复。

**Non-Goals:** 外部搜索服务、自动推荐、联想与搭配实验。

## Decisions

1. **分类边界**：以实际分类生成入口，统一将 ID 与 slug 解析为分类集合，明确区分未传分类和解析失败，过滤未上架商品。

2. **条件与历史**：扩展 buildProductQueryString 与服务端查询解析，列表和计数共用过滤条件，以稳定次序分页，避免仅过滤当前页。

3. **搜索与恢复**：在 getProductList 优先匹配商品或有效规格的准确 SKU，保留关键词检索；用 #6 的双语状态与可键盘操作的提交、清空和重试入口。

## Risks / Trade-offs

旧分类或请求失败被当成无筛选会误导 → 保留可识别的 ID 与 slug，无法解析时显示明确状态，回退仍保留已发布限制。

## Verification

扩展 products/query 与 product-search 测试，复核父子分类、库存、准确 SKU、分页计数和 URL 往返，并实测双语手机与桌面键盘。

验收依据（[#14](https://github.com/durunsong/yoyo_mall/issues/14)）：

- **AC1** 有效分类含正确子分类，未知分类不返回全部；清除筛选可恢复商品，空结果与服务失败提示不同。
- **AC2** 多条件组合结果和数量一致，改筛选重回第一页，前进后退与分享后的 URL 可复现。
- **AC3** 移动与键盘可提交、清空和重试，准确型号可找到，前台不显示未上架商品。

本项交付独立回归；跨项 E2E 由 [#27 verify-shopping-fulfillment-e2e](https://github.com/durunsong/yoyo_mall/issues/27) 在全部前置完成后验收。
