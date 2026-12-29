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

## 存量库兼容与发布验证

基于 `3335887`，在缺跨境列的旧结构上，Prisma 默认全列读取出现 `P2022`（`products.hsCode`、`product_variants.imageId`、`system_settings.defaultCountry`）。页面可以在内容加载失败时先返回 200。

- `src/lib/server/storefront-fields.ts` 仅读当前 schema 三张表的列名，按白名单选择已存在的扩展字段。只缓存结构 60 秒，读失败允许下一次重试。数据库补齐后自动恢复读取；所有生产库对齐且回滚窗口结束后移除兼容探测。价格、发布状态、库存等核心列始终必读，故障不当作空目录。
- 列表、详情、实时规格及购物车共用字段策略；无规格图时沿用所属商品图片。心愿单不能新增或返回非发布商品，不删除原收藏记录。保留旧站语言，未配置的展示项沿用已有默认值。禁止把展示默认值用于订单计费。
- 回滚可重新部署上一版，无数据迁移。正式库迁移、购物车合并回执、订单及支付仍按各自前置验收。本次不跳过迁移核对，不写入示例市场或历史订单。
- 在独立本地测试库隐藏可选列，Chrome 经根路径、搜索和详情核对内容；补测旧库购物车和心愿单。生产部署成功后运行 `.github/workflows/catalog-smoke.yml`，对当前有上架商品的站点做匿名 GET，不传递凭据、不记录正文，不替代 #27 交易验收。
