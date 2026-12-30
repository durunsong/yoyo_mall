# multilingual-catalog-search Specification

## Purpose

本能力用于让同一商品的有效中英文名称与别名指向同一结果，去重后再计数分页。在多市场运营中，尤其要保证双重命中去重：该商品在结果集合和总数中只计一次，翻页无遗漏或重复。

## Requirements

### Requirement: 跨语商品命中与排序

系统 SHALL 让同一商品的有效中英文名称与别名指向同一结果，去重后再计数分页。

#### Scenario: AC1 · 分别搜索书架、bookcase、bookshelf 和完整 SKU

- **WHEN** 分别搜索书架、bookcase、bookshelf 和完整 SKU
- **THEN** 前三词均返回同一唯一在售 ID，接口与页面总数、分页一致；SKU 精确项优先。

#### Scenario: AC2 · 筛选后翻页、切语、后退并刷新

- **WHEN** 筛选后翻页、切语、后退并刷新
- **THEN** 切语言、回退和刷新不丢关键词、有效分类及排序，分类仍按稳定 ID 过滤。

#### Scenario: AC3 · 搜索仅草稿或下架的词

- **WHEN** 搜索仅草稿或下架的词，再模拟检索服务异常
- **THEN** 下架、草稿译文、停用 SKU 不泄露；无命中显示可清除筛选的空态，服务异常不冒充零结果。

#### Scenario: 双重命中去重

- **WHEN** 同一商品的原文、译名和别名同时匹配，且与另一商品分处翻页边界
- **THEN** 该商品在结果集合和总数中只计一次，翻页无遗漏或重复。
