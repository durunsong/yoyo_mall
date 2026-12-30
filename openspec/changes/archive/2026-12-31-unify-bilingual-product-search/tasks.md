# Tasks

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#59 让中英文搜索命中同一商品](https://github.com/durunsong/yoyo_mall/issues/59) · `main` · A3（一期 · 动态内容双语化） · `YO-MARKETS-V1-A3`

直接前置：[A2 #58 localize-catalog-content](../2026-12-31-localize-catalog-content/proposal.md)。本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。

[设计与验收](design.md) · [场景](specs/multilingual-catalog-search/spec.md) · [隔离与验证约定](../../../multi-market-operations.md)

## 1. 跨语商品命中与排序

- [x] 1.1 编写最小失败用例：分别搜索书架、bookcase、bookshelf 和完整 SKU。执行并确认失败原因是尚未满足「让同一商品的有效中英文名称与别名指向同一结果，去重后再计数分页」，不是环境或样本异常。
- [x] 1.2 提取 getProductList 与公开 API 共用的匹配条件，先合并有效译文、原文和别名命中的商品 ID。运行针对该规则的单元测试，确认有效样本与拒绝分支可区分。
- [x] 1.3 对照旧样本验证兼容：使用现有 PostgreSQL；不在请求时调 AI。全局同义词、联想和市场热度另交第五期。 若涉及迁移，在隔离新旧库重放并演练恢复，记录前后对照；否则附旧入口回归结果。

## 2. 入口联调与失败保护

- [x] 2.1 在去重集上应用现有筛选和 SKU 精确优先级，以稳定 ID 破平局；前端按同一查询串恢复结果。补齐该入口的集成测试并运行，逐项核对 AC1：前三词均返回同一唯一在售 ID，接口与页面总数、分页一致；SKU 精确项优先。
- [x] 2.2 针对「直接联表分页会重复计数」落实以下保护：同时命中两种语言的商品须在全部分页与总数中只计一次。按下列条件逐个先写失败测试再实现保护，确认拒绝后仍可安全继续或重试。
- [x] 2.3 编写并运行 AC2：筛选后翻页、切语、后退并刷新。断言：切语言、回退和刷新不丢关键词、有效分类及排序，分类仍按稳定 ID 过滤。
- [x] 2.4 编写并运行 AC3：搜索仅草稿或下架的词，再模拟检索服务异常。断言：下架、草稿译文、停用 SKU 不泄露；无命中显示可清除筛选的空态，服务异常不冒充零结果。
- [x] 2.5 补充并运行「双重命中去重」回归：同一商品的原文、译名和别名同时匹配，且与另一商品分处翻页边界。预期：该商品在结果集合和总数中只计一次，翻页无遗漏或重复。

## 3. 独立验收与交接

- [x] 3.1 从真实入口实际执行：录入双语书架、别名 bookshelf、同名下架商品和另一款近似 SKU；从首页搜索与 /products 分别搜书架、bookcase、bookshelf、精确 SKU，翻页后回退。校验中英、键盘与手机操作，比较授权和拒绝结果。 保存匿名输入、预期、实际结果及失败复测记录，供 #56 复用。
- [x] 3.2 在隔离环境实际运行 `python3 tests/e2e/batch.py --only jest catalog visibility`、`pnpm type-check`、`pnpm lint:check`；核对新增断言确实执行且旧回归通过，记录版本与退出码。涉及词典时再运行 `node scripts/check-storefront-i18n.cjs`。
