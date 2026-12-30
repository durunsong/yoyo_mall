# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#59 让中英文搜索命中同一商品](https://github.com/durunsong/yoyo_mall/issues/59) · `main` · A3（一期 · 动态内容双语化） · `YO-MARKETS-V1-A3`

## Context

英文站同一目录搜 bookcase 为 0、书架为 1；页面查询及 API 主要匹配单份名称、描述、SKU 和标签。见[提案](proposal.md)及[行为契约](specs/multilingual-catalog-search/spec.md)。

- 入口与影响面：/products、src/components/products/product-list-client.tsx、src/lib/server/products.ts、src/app/api/products/route.ts、src/lib/products/query.ts。
- 直接前置：[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)。
- 已合入的复用基线：[improve-catalog-discovery](../../improve-catalog-discovery/proposal.md)（[#14](https://github.com/durunsong/yoyo_mall/issues/14)）、[enable-variant-purchasing](../../enable-variant-purchasing/proposal.md)（[#13](https://github.com/durunsong/yoyo_mall/issues/13)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 跨语商品命中与排序。统一页面及公开 API 的搜索条件；覆盖可用原文、已发布译名、描述及商品别名。按商品 ID 去重后计数分页，保留商品和有效规格 SKU 精确置顶、分类、价格、有货、排序与 URL 状态。

**Non-Goals:** 使用现有 PostgreSQL；不在请求时调 AI。全局同义词、联想和市场热度另交第五期。

## Decisions

1. 提取 getProductList 与公开 API 共用的匹配条件，先合并有效译文、原文和别名命中的商品 ID。
2. 在去重集上应用现有筛选和 SKU 精确优先级，以稳定 ID 破平局；前端按同一查询串恢复结果。
3. 直接联表分页会重复计数，因此同时命中两种语言的商品须在全部分页与总数中只计一次。

## Risks / Trade-offs

- [直接联表分页会重复计数] → 以「筛选后翻页、切语、后退并刷新」验证：切语言、回退和刷新不丢关键词、有效分类及排序，分类仍按稳定 ID 过滤。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先用原入口和旧数据做对照，再小范围启用新读路径。回退时停用新入口并清理对应缓存，保留原有 URL、偏好和业务记录；不能绕过可见性、报价或授权校验。

## Verification

录入双语书架、别名 bookshelf、同名下架商品和另一款近似 SKU；从首页搜索与 /products 分别搜书架、bookcase、bookshelf、精确 SKU，翻页后回退。

### Acceptance Criteria

1. 前三词均返回同一唯一在售 ID，接口与页面总数、分页一致；SKU 精确项优先。
2. 切语言、回退和刷新不丢关键词、有效分类及排序，分类仍按稳定 ID 过滤。
3. 下架、草稿译文、停用 SKU 不泄露；无命中显示可清除筛选的空态，服务异常不冒充零结果。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
