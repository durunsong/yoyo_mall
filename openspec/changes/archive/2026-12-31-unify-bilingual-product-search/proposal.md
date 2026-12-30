# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#59 让中英文搜索命中同一商品](https://github.com/durunsong/yoyo_mall/issues/59) · `main` · A3（一期 · 动态内容双语化） · `YO-MARKETS-V1-A3`

## Why

英文站同一目录搜 bookcase 为 0、书架为 1；页面查询及 API 主要匹配单份名称、描述、SKU 和标签。

## What Changes

- 统一页面及公开 API 的搜索条件；覆盖可用原文、已发布译名、描述及商品别名。按商品 ID 去重后计数分页，保留商品和有效规格 SKU 精确置顶、分类、价格、有货、排序与 URL 状态。
- 范围边界：使用现有 PostgreSQL；不在请求时调 AI。全局同义词、联想和市场热度另交第五期。

## Capabilities

### New Capabilities

- `multilingual-catalog-search`：跨语商品命中与排序，见[行为与场景](specs/multilingual-catalog-search/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/products、src/components/products/product-list-client.tsx、src/lib/server/products.ts、src/app/api/products/route.ts、src/lib/products/query.ts。
- 直接前置：[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
