# Design

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#82 按市场提供搜索联想和零结果推荐](https://github.com/durunsong/yoyo_mall/issues/82) · `main` · E1（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E1`

## Context

双语检索与人工热搜不能覆盖前缀、同义词组和零结果运营。见[提案](proposal.md)及[行为契约](specs/market-search-suggestions/spec.md)。

- 入口与影响面：/admin 搜索管理、/products、src/components/{layout/shadcn-header,products/product-search}.tsx、src/lib/server/products.ts。
- 直接前置：[A4 #60 configure-localized-search-prompts](../2026-12-31-configure-localized-search-prompts/proposal.md)、[B5 #68 align-market-catalog-prices](../2026-12-31-align-market-catalog-prices/proposal.md)、[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)。
- 已合入的复用基线：[improve-catalog-discovery](../../improve-catalog-discovery/proposal.md)（[#14](https://github.com/durunsong/yoyo_mall/issues/14)）、[unify-published-product-reviews](../../unify-published-product-reviews/proposal.md)（[#15](https://github.com/durunsong/yoyo_mall/issues/15)）。沿用既有主规格的购物车同步和账户隔离约束。

## Goals / Non-Goals

**Goals:** 市场联想与零结果推荐。基于现有 PostgreSQL 配置市场热词、语言同义词、关键词关联商品/分类及零结果推荐；联想支持前缀和键盘选择。保留精确 SKU 优先，相关性、价格、销量、上架时间排序使用可核验数据与稳定次序。

**Non-Goals:** 不接外部搜索服务或个性画像；推荐区不能伪造命中数量，销量沿用已核实有效销量。

## Decisions

1. 复用 A3 匹配集和 A4 目标解析，扩展分市场热词、语言同义词及前缀候选。
2. 按输入序列与市场隔离请求；沿用精确 SKU 优先和稳定排序，零结果推荐单列且重新验可售。
3. 把推荐混入结果会污染搜索统计，因此真实总数保持零，推荐点击与命中分开。

## Risks / Trade-offs

- [把推荐混入结果会污染搜索统计] → 以「搜索未知词且推荐中存在禁售、无价和下架商品」验证：零命中仍显示 0，推荐单独标识，禁售、下架、缺价商品不误导购买。
- [回归与权限] → 界面覆盖中英、桌面/手机及键盘操作；读写按既有角色校验，兼容旧数据。

## Migration Plan

先在空库及带旧记录的隔离库验证兼容读法。结构变更只做增量，迁移和补录分开；补录按稳定键重跑两次并比对数量及旧字段，保存恢复前后的差异。先启用读取再放开写入。异常时暂停新增写入、恢复上个有效读版本并保留历史，不删新记录或倒退外部动作。

## Verification

给甲市场配耳机同义词、iPhone 前缀及推荐分类，乙市场禁售其中一款；快速输入 iph、耳机、未知词并切市场和排序。

### Acceptance Criteria

1. 对应联想与目标正确，慢响应不会盖过新输入；手机和键盘能选、退、清空。
2. 零命中仍显示 0，推荐单独标识，禁售、下架、缺价商品不误导购买。
3. SKU 优先与去重分页不回退；关闭联想后原搜索、手选热搜仍可用。

本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
