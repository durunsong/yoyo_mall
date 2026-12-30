# Proposal

[#55 打通多市场运营](https://github.com/durunsong/yoyo_mall/issues/55) · [#73 补齐首页三类模块的前台展示](https://github.com/durunsong/yoyo_mall/issues/73) · `main` · C2（三期 · 后台与店铺装修） · `YO-MARKETS-V1-C2`

## Why

后台可添加促销横幅、品牌展示和内容卡片，但提示前台暂不展示；读取器重点处理轮播、分类与商品区。

## What Changes

- 补齐三类模块配置校验、翻译、排序、启停、图片及跳转解析；已有轮播、分类和商品模块同一编排顺序。按市场过滤不适用目标，未支持类型不提供添加按钮。
- 范围边界：保留历史 JSON、禁用内容与手选去重；不自动上线旧样例模块，旧未渲染项需运营确认。

## Capabilities

### New Capabilities

- `homepage-module-rendering`：六类首页模块编排，见[行为与场景](specs/homepage-module-rendering/spec.md)。

### Modified Capabilities

无。保留已有购物车同步和账户会话主规格的行为。

## Impact

- 涉及：/admin/home-config、/api/admin/home-config、/api/home-config、src/lib/server/storefront-home.ts、src/components/home/home-page-client.tsx。
- 直接前置：[A5 #61 localize-storefront-campaign-content](../2026-12-31-localize-storefront-campaign-content/proposal.md)、[B5 #68 align-market-catalog-prices](../2026-12-31-align-market-catalog-prices/proposal.md)、[C1 #72 reorganize-admin-navigation](../2026-12-31-reorganize-admin-navigation/proposal.md)。
- 本项独立验证并交付可重跑样本；跨项 E2E 由 [#56](https://github.com/durunsong/yoyo_mall/issues/56) 六期收口 在全部前置就绪后执行。
- [批次索引](../../../multi-market-operations.md) · [设计与验收](design.md) · [任务](tasks.md)
