# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#83 统计热词与无结果搜索](https://github.com/durunsong/yoyo_mall/issues/83) · `main` · E2（五期 · 搜索、SEO 与营销） · `YO-MARKETS-V1-E2`

## Why

已有购买漏斗和统计开关，缺少按搜索词定位无结果和后续点击的运营视图。

## What Changes

- 记录明确提交、命中数和结果点击；按语言、市场、时段聚合热词、无结果次数与占比，给出分母和跳转热搜配置入口。先脱敏排除疑似个人信息，沿用同意、开关和去重规则。
- 范围边界：不记录逐键输入或原始敏感内容；统计故障不能阻塞检索，历史缺数据不补造。

## Capabilities

### New Capabilities

- `search-outcome-analytics`：搜索统计与隐私，见[行为与场景](specs/search-outcome-analytics/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/api/shopping-events、src/lib/server/funnel.ts、/admin/analytics、/api/admin/analytics、后台搜索管理。
- 直接前置：[E1 #82 extend-market-search-discovery](../2026-12-31-extend-market-search-discovery/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
