# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#60 配置双语热搜与搜索提示](https://github.com/durunsong/yoyo_mall/issues/60) · `main` · A4（一期 · 动态内容双语化） · `YO-MARKETS-V1-A4`

## Why

顶栏与商品页有搜索输入和筛选，未见顾客热搜运营入口；/api/admin/search 是后台检索，不能作为顾客搜索。

## What Changes

- 保存搜索项、展示顺序、启停、各语种提示/名称/别名及目标类型。目标用商品 ID、分类 ID 或明确的关键词规则；切语言只变展示，别名接入商品检索。桌面和移动共用配置。
- 范围边界：保留旧自由文本与查询链接；无配置继续用词典提示，不向顾客暴露后台检索数据。

## Capabilities

### New Capabilities

- `localized-search-prompts`：双语热搜与目标跳转，见[行为与场景](specs/localized-search-prompts/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin 下新增搜索管理；src/components/layout/shadcn-header.tsx、src/components/products/product-search.tsx、/products。
- 直接前置：[A3 #59 unify-bilingual-product-search](../2026-12-31-unify-bilingual-product-search/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
