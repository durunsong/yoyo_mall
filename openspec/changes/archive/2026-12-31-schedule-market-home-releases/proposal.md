# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#74 按市场预览定时发布并恢复装修版本](https://github.com/durunsong/yoyo_mall/issues/74) · `main` · C3（三期 · 后台与店铺装修） · `YO-MARKETS-V1-C3`

## Why

已有保存和首页预览，缺少隔离草稿、市场投放、定时生效与版本恢复的一致流程。

## What Changes

- 将已验证模块、图片引用与目标市场保存为版本；草稿与线上隔离，预览可切市场、语言、手机和桌面。展示时区，按生效区间选择唯一版本，冲突时阻止发布；切换后失效对应缓存，恢复创建新版本。
- 范围边界：兼容历史已生效配置作为初始版；预览仅授权可见且不索引。无指定市场内容沿用已发布通用版本，禁售规则仍有效。

## Capabilities

### New Capabilities

- `market-home-releases`：定时投放与版本恢复，见[行为与场景](specs/market-home-releases/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/home-config、/admin/home-config/banners、HomeConfig、HomeBanner、src/lib/server/{storefront-home,revalidate}.ts。
- 直接前置：[C2 #73 render-merchandising-modules](../2026-12-31-render-merchandising-modules/proposal.md)、[B4 #67 select-shopping-preferences](../2026-12-31-select-shopping-preferences/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
