# Design

[#135 自助发布多语言商城](https://github.com/durunsong/yoyo_mall/issues/135) · [#151 E1 让热搜配置和商品检索跟随语言](https://github.com/durunsong/yoyo_mall/issues/151) · `YO-L10N-V1-E1` · `main`

## Context

搜索配置使用 zh/en 和两组别名，presentPrompts 非中文一律取英文；translatedIds 仅检索中英。新增语种可能出现详情能看、搜索找不到。

改动入口与消费方：`/admin/settings` 搜索配置、`/api/admin/search-prompts`、`src/lib/products/prompts.ts`、`server/{search-prompts,prompt-identity,products}.ts`、搜索框/联想/统计。

直接前置：[#149 D3](https://github.com/durunsong/yoyo_mall/issues/149) `publish-multilingual-products`、[#150 D4](https://github.com/durunsong/yoyo_mall/issues/150) `backfill-locale-content`。本项交付独立回归和可复用样本；跨项 E2E 由 [#136 F3](https://github.com/durunsong/yoyo_mall/issues/136) `verify-self-service-localization` 在依赖齐备后实跑。

## Goals / Non-Goals

**目标：** 按语言发布搜索提示、热词和别名，使不同语言的检索和点击都指向正确的可售资源，不改变原有推荐意图。契约：[localized-search-prompts](specs/localized-search-prompts/spec.md)、[multilingual-catalog-search](specs/multilingual-catalog-search/spec.md)。

**非目标与兼容：** 不让 AI 修改商品/分类目标、排序、开关、国家或链接，关键词不能因改显示标签指错结果。未译热词按现有隐藏规则，不展示未审稿；不对顾客搜索词实时翻译。

## Decisions

为旧配置保留稳定条目标识，按语言存文案和别名，把关键词意图与显示标签分开。按当前市场过滤公开结果，再按商品 ID 去重和计数；不能取数组位置或译后文本作关联键。

按稳定条目 ID 和语言存提示、热词、推荐标签、别名及关键词意图；复用原页编辑和审核。按有效发布目录与市场检索译名/别名，保留跨语言召回和商品去重；区分翻译同一目标和市场独立推荐。兼容旧字段读写并提供可回退升级验证。

## Risks / Trade-offs

重排串词、别名冲突或跨市场泄漏 → 写入时定位同范围歧义；搜索框、联想、零结果推荐与列表公用可见性，禁用和恢复都刷新索引。

## Migration Plan

以旧中英条目建立稳定映射，验证旧接口写两语不删除第三语。回退到兼容读时保留扩展译文并重建有效索引，核对历史点击目标。

## Verification

- **真实入口：** `/admin/settings` → 搜索配置；前台首页搜索框 → 热门项/联想/零结果推荐 → `/products?search=…` → 商品详情。
- **前置数据：** 旧中英手机配件搜索配置；商品、分类、关键词各一项，日语译名和别名、两个市场、一件禁售商品。
- **操作：** 只写中文提示和热词，异步后修订日语并发布；切语检查占位和热词，点各类目标，按日语译名、别名、英文和 SKU 搜索。再重排、改市场、停用和回滚。

扩展 `tests/e2e/` 下已有分组并接入 `batch.py`，实跑 `python3 tests/e2e/batch.py --only catalog indexing legacy`；需确认新断言确实执行，不能只引用旧用例。界面检查覆盖旧中英文入口、键盘和窄屏。

### Acceptance Criteria

- **AC1** 标签和占位随语言，市场独有推荐只在指定市场出现；点击与搜索均命中同一可售 ID，列表计数去重，排序不串译。
- **AC2** 重复别名冲突有明确提示；停用/下架/禁售和未审内容不可被联想或索引泄漏，旧中英结果与搜索统计仍可用。
- **AC3** 新增语种历史补译可发现旧配置；恢复后新会话与接口同步，顾客搜索无外呼。复用 `search-prompts.cjs`、`bilingual-search.cjs`。
